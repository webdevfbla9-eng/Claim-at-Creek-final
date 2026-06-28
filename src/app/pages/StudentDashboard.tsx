import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { Home, Search, FileText, AlertCircle, Package, Upload, User, Camera, X, QrCode, Map } from "lucide-react";
import ClaimItemForm from "../components/ClaimItemForm";
import AchievementsSection from "../components/AchievementsSection";
import ReportFoundItemForm from "../components/ReportFoundItemForm";
import ReportLostItemForm from "../components/ReportLostItemForm";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import logoImg from "../../imports/ChatGPT_Image_Jun_27__2026_at_06_14_00_PM-removebg-preview.png";
import NotificationBell from "../components/NotificationBell";
import { toast } from "sonner";
import { supabase } from "../utils/supabase";
import { publicAnonKey } from "/utils/supabase/info";

type FormType = "claim" | "found" | "lost" | null;

interface UserProfile {
  userId: string;
  email: string;
  fullName: string;
  isAdmin: boolean;
  claimFormCount: number;
  lostFormCount: number;
  foundFormCount: number;
  profilePictureUrl: string | null;
}

export default function StudentDashboard() {
  const navigate = useNavigate();
  const [activeForm, setActiveForm] = useState<FormType>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [editFullName, setEditFullName] = useState("");

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      // Get current session first
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError) {
        console.error("Session error:", sessionError);
        toast.error("Authentication error occurred");
        navigate("/");
        return;
      }

      if (!session) {
        // No session exists - user is not logged in
        navigate("/");
        return;
      }

      // Get user from session
      const user = session.user;

      // Get profile from database
      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();

      if (profileError) {
        console.error("Profile fetch error:", profileError);
        toast.error("Failed to load profile");
        navigate("/");
        return;
      }

      // Check if user has student role
      if (profileData.role === "admin") {
        toast.error("Redirecting to admin dashboard...");
        navigate("/admin-dashboard");
        return;
      }

      // Fetch form counts from database
      const [foundResponse, lostResponse, claimsResponse] = await Promise.all([
        fetch(
          `https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/found-items`,
          {
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
            },
          }
        ),
        fetch(
          `https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/lost-items`,
          {
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
            },
          }
        ),
        fetch(
          `https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/item-claims`,
          {
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
            },
          }
        ),
      ]);

      const foundResult = await foundResponse.json();
      const lostResult = await lostResponse.json();
      const claimsResult = await claimsResponse.json();

      // Count only items submitted by this user
      const foundCount = (foundResult.items || []).filter((item: any) => item.reported_by === user.id).length;
      const lostCount = (lostResult.items || []).filter((item: any) => item.reported_by === user.id).length;
      const claimCount = (claimsResult.claims || []).filter((claim: any) => claim.submitted_by === user.id).length;

      console.log('📊 Dashboard counts for user:', user.id);
      console.log('Found items:', foundCount);
      console.log('Lost items:', lostCount);
      console.log('Claims:', claimCount);

      setProfile({
        userId: user.id,
        email: profileData.email,
        fullName: profileData.full_name,
        isAdmin: profileData.role === "admin",
        claimFormCount: claimCount,
        lostFormCount: lostCount,
        foundFormCount: foundCount,
        profilePictureUrl: profileData.avatar_url,
      });
      setEditFullName(profileData.full_name);
    } catch (error: any) {
      console.error("Error loading profile:", error);
      toast.error("Failed to load profile");
      navigate("/");
    } finally {
      setLoading(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadingImage(true);

    try {
      // Get current user
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        toast.error('Not authenticated');
        setUploadingImage(false);
        return;
      }

      // Create form data
      const formData = new FormData();
      formData.append('image', file);
      formData.append('user_id', user.id);

      // Upload via server endpoint (bypasses RLS)
      const response = await fetch(
        'https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/profile-picture',
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
          },
          body: formData,
        }
      );

      const result = await response.json();

      if (!response.ok) {
        console.error('Upload error:', result);
        toast.error(result.error || 'Failed to upload image');
        setUploadingImage(false);
        return;
      }

      // Update local state
      setProfile({
        ...profile,
        profilePictureUrl: result.imageUrl,
      });

      toast.success('Profile picture updated!');
    } catch (error: any) {
      console.error('Error uploading image:', error);
      toast.error(error.message || 'Failed to upload image');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!profile) return;

    try {
      const { error } = await supabase
        .from("profiles")
        .update({ full_name: editFullName })
        .eq("id", profile.userId);

      if (error) {
        console.error("Update error:", error);
        toast.error("Failed to update profile");
        return;
      }

      setProfile({
        ...profile,
        fullName: editFullName,
      });

      setIsEditingProfile(false);
      toast.success("Profile updated successfully!");
    } catch (error: any) {
      console.error("Error updating profile:", error);
      toast.error(error.message || "Failed to update profile");
    }
  };

  const handleFormSubmit = async (data: any, formType: FormType) => {
    if (!profile) return;

    try {
      if (formType === "found") {
        // Get session for user
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          toast.error("Authentication required");
          return;
        }

        // Create FormData for multipart upload
        const formData = new FormData();
        formData.append('reporter_name', data.fullName);
        formData.append('reporter_email', data.email);
        formData.append('phone_number', data.phone);
        formData.append('item_name', data.itemFound);
        formData.append('found_location', data.location);
        formData.append('item_description', data.description);
        formData.append('item_type', data.itemType);
        formData.append('color', data.color || '');  // Add color field
        formData.append('user_id', user.id);  // Add user_id
        
        if (data.image) {
          formData.append('image', data.image);
        }

        // Submit to server
        const response = await fetch(
          `https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/found-items`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
            },
            body: formData,
          }
        );

        const result = await response.json();

        if (!response.ok) {
          console.error("Server error:", result);
          toast.error(result.error || "Failed to submit report");
          return;
        }

        toast.success("Found item reported successfully! Pending admin approval.");
        awardBadge(user.id, "first_report");

        // Update local form count
        setProfile(prev => ({
          ...prev!,
          foundFormCount: prev!.foundFormCount + 1,
        }));
      } else if (formType === "lost") {
        // Get session for user
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          toast.error("Authentication required");
          return;
        }

        // Create FormData for multipart upload
        const formData = new FormData();
        formData.append('reporter_name', data.fullName);
        formData.append('reporter_email', data.email);
        formData.append('phone_number', data.phone);
        formData.append('item_name', data.itemLost);
        formData.append('lost_location', data.location);
        formData.append('item_description', data.description);
        formData.append('user_id', user.id);  // Add user_id
        
        if (data.image) {
          formData.append('image', data.image);
        }

        // Submit to server
        const response = await fetch(
          `https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/lost-items`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
            },
            body: formData,
          }
        );

        const result = await response.json();

        if (!response.ok) {
          console.error("Server error:", result);
          toast.error(result.error || "Failed to submit report");
          return;
        }

        toast.success("Lost item reported successfully! Pending admin approval.");
        awardBadge(user.id, "first_report");

        // Update local form count
        setProfile(prev => ({
          ...prev!,
          lostFormCount: prev!.lostFormCount + 1,
        }));
      } else if (formType === "claim") {
        // Get session for user
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) {
          toast.error("Authentication required");
          return;
        }

        // Submit claim to server
        const response = await fetch(
          `https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/item-claims`,
          {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              claimant_name: data.fullName,
              claimant_email: data.email,
              phone_number: data.phone,
              item_type: data.itemType,
              lost_location: data.location,
              item_description: data.description,
              date_lost: data.dateLost,
              user_id: user.id,  // Add user_id
            }),
          }
        );

        const result = await response.json();

        if (!response.ok) {
          console.error("Server error:", result);
          
          // Show detailed SQL setup instructions if it's a schema error
          if (result.sqlCommand) {
            toast.error(result.error || "Database setup required", {
              duration: 10000,
            });
            alert(`
⚠️ DATABASE NOT SET UP CORRECTLY!

You need to run this SQL in Supabase:

1. Go to: https://supabase.com/dashboard
2. Click "SQL Editor"
3. Paste and run:

${result.sqlCommand}

Then try again!
            `);
          } else {
            toast.error(result.error || "Failed to submit claim");
          }
          return;
        }

        toast.success("Claim submitted successfully! Pending admin approval.");
        awardBadge(user.id, "helpful_bruin");

        // Update local form count
        setProfile(prev => ({
          ...prev!,
          claimFormCount: prev!.claimFormCount + 1,
        }));
      }
    } catch (error: any) {
      console.error("Error submitting form:", error);
      toast.error(error.message || "Failed to submit form");
    }
  };

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut();
      navigate("/");
      toast.success("Logged out successfully");
    } catch (error: any) {
      console.error("Logout error:", error);
      toast.error("Failed to logout");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <Package size={48} className="mx-auto mb-4 animate-pulse" style={{ color: "#54a5d5" }} />
          <p className="text-gray-600">Loading your dashboard...</p>
        </div>
      </div>
    );
  }

  if (!profile) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="sticky top-0 z-40 shadow-md" style={{ backgroundColor: "#54a5d5" }}>
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <ImageWithFallback src={logoImg} alt="Claim at Creek logo" className="h-10 w-auto object-contain" />
            <h1 className="text-2xl font-bold text-white">Claim at Creek</h1>
          </div>
          
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate("/student/dashboard")}
              className="flex items-center gap-2 px-4 py-2 text-white hover:bg-[#FF746C] rounded-lg transition-colors"
            >
              <Home size={20} />
              <span>Home</span>
            </button>
            <button
              onClick={() => navigate("/student/search")}
              className="flex items-center gap-2 px-4 py-2 text-white hover:bg-[#FF746C] rounded-lg transition-colors"
            >
              <Search size={20} />
              <span>Search</span>
            </button>

            {/* User info */}
            <div className="flex items-center gap-3 px-4 py-2 bg-white/10 rounded-lg">
              <div className="text-right text-sm">
                <p className="text-white font-medium">{profile?.fullName}</p>
                <p className="text-white/70 text-xs">
                  {profile?.claimFormCount || 0} claims · {profile?.lostFormCount || 0} lost · {profile?.foundFormCount || 0} found
                </p>
              </div>

              {/* Avatar with Edit Button */}
              <button
                onClick={() => setIsEditingProfile(true)}
                className="relative group"
              >
                {profile?.profilePictureUrl ? (
                  <img
                    src={profile.profilePictureUrl}
                    alt="User Avatar"
                    className="w-10 h-10 rounded-full object-cover border-2 border-white"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-white/20 border-2 border-white flex items-center justify-center">
                    <User size={20} className="text-white" />
                  </div>
                )}
                <div className="absolute inset-0 bg-black/40 rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <Camera size={16} className="text-white" />
                </div>
              </button>
            </div>

            <NotificationBell />

            <button
              onClick={handleLogout}
              className="px-4 py-2 bg-white/20 hover:bg-[#FF746C] text-white rounded-lg transition-colors"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="flex">
        {/* Sidebar */}
        <aside className="w-80 min-h-[calc(100vh-73px)] p-6 shadow-lg" style={{ backgroundColor: "#54a5d5" }}>
          <nav className="space-y-4">
            

            <button
              onClick={() => setActiveForm("lost")}
              className="w-full flex items-center gap-4 px-6 py-4 bg-white text-gray-800 rounded-xl hover:bg-[#FF746C] hover:text-white hover:shadow-lg transition-all group"
            >
              <AlertCircle size={24} className="text-[#54a5d5] group-hover:text-white" />
              <div className="text-left">
                <div className="font-semibold">Report Lost Item</div>
                <div className="text-sm text-gray-600 group-hover:text-white/80">Lost something?</div>
              </div>
            </button>

            <button
              onClick={() => setActiveForm("found")}
              className="w-full flex items-center gap-4 px-6 py-4 bg-white text-gray-800 rounded-xl hover:bg-[#FF746C] hover:text-white hover:shadow-lg transition-all group"
            >
              <Package size={24} className="text-[#54a5d5] group-hover:text-white" />
              <div className="text-left">
                <div className="font-semibold">Report Found Item</div>
                <div className="text-sm text-gray-600 group-hover:text-white/80">Found an item?</div>
              </div>
            </button>

            <button
              onClick={() => navigate("/qr-codes")}
              className="w-full flex items-center gap-4 px-6 py-4 bg-white text-gray-800 rounded-xl hover:bg-[#FF746C] hover:text-white hover:shadow-lg transition-all group"
            >
              <QrCode size={24} className="text-[#54a5d5] group-hover:text-white" />
              <div className="text-left">
                <div className="font-semibold">My QR Codes</div>
                <div className="text-sm text-gray-600 group-hover:text-white/80">Register belongings</div>
              </div>
            </button>

            <button
              onClick={() => navigate("/campus-map")}
              className="w-full flex items-center gap-4 px-6 py-4 bg-white text-gray-800 rounded-xl hover:bg-[#FF746C] hover:text-white hover:shadow-lg transition-all group"
            >
              <Map size={24} className="text-[#54a5d5] group-hover:text-white" />
              <div className="text-left">
                <div className="font-semibold">Campus Map</div>
                <div className="text-sm text-gray-600 group-hover:text-white/80">See where items were found</div>
              </div>
            </button>
          </nav>

          <div className="mt-8 p-6 bg-white/10 rounded-xl text-white">
            <h3 className="font-semibold mb-2">Quick Tips</h3>
            <ul className="text-sm space-y-2">
              <li>• Provide detailed descriptions</li>
              <li>• Include photos when possible</li>
              <li>• Check back regularly</li>
              <li>• Contact admin for urgent items</li>
            </ul>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-8">
          <div className="max-w-4xl mx-auto">
            <h2 className="text-3xl font-bold text-gray-800 mb-4">Welcome to Claim at Creek</h2>
            <p className="text-gray-600 mb-8">
              Cherry Creek High School's Lost & Found Management System. Use the sidebar to report lost or found items, or search for your missing belongings.
            </p>

            {/* Stats Tiles */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
              <div className="p-6 rounded-xl shadow-lg border-2 border-[#54a5d5]/30" style={{ background: 'linear-gradient(to bottom right, rgba(84, 165, 213, 0.15), rgba(39, 67, 138, 0.25))' }}>
                <div className="flex items-center justify-between mb-2">
                  <FileText size={32} className="text-[#54a5d5]" />
                  <span className="text-4xl font-bold text-gray-800">{profile?.claimFormCount || 0}</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-800">Items Claimed</h3>
                <p className="text-sm text-gray-600 mt-1">Total claim requests submitted</p>
              </div>

              <div className="p-6 rounded-xl shadow-lg border-2 border-[#C21807]/30" style={{ background: 'linear-gradient(to bottom right, rgba(194, 24, 7, 0.15), rgba(139, 21, 5, 0.25))' }}>
                <div className="flex items-center justify-between mb-2">
                  <AlertCircle size={32} className="text-[#C21807]" />
                  <span className="text-4xl font-bold text-gray-800">{profile?.lostFormCount || 0}</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-800">Lost Items Reported</h3>
                <p className="text-sm text-gray-600 mt-1">Items you've reported as lost</p>
              </div>

              <div className="p-6 rounded-xl shadow-lg border-2 border-emerald-500/30" style={{ background: 'linear-gradient(to bottom right, rgba(16, 185, 129, 0.15), rgba(13, 148, 136, 0.25))' }}>
                <div className="flex items-center justify-between mb-2">
                  <Package size={32} className="text-emerald-600" />
                  <span className="text-4xl font-bold text-gray-800">{profile?.foundFormCount || 0}</span>
                </div>
                <h3 className="text-lg font-semibold text-gray-800">Found Items Reported</h3>
                <p className="text-sm text-gray-600 mt-1">Items you've found and reported</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="bg-white p-6 rounded-xl shadow-md">
                <div className="w-12 h-12 rounded-lg flex items-center justify-center mb-4" style={{ backgroundColor: "#e8f4fa" }}>
                  <FileText size={24} style={{ color: "#54a5d5" }} />
                </div>
                <h3 className="font-semibold text-gray-800 mb-2">Claim Items</h3>
                <p className="text-sm text-gray-600">
                  Submit a claim request for items you've lost
                </p>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-md">
                <div className="w-12 h-12 rounded-lg flex items-center justify-center mb-4" style={{ backgroundColor: "#e8f4fa" }}>
                  <Search size={24} style={{ color: "#54a5d5" }} />
                </div>
                <h3 className="font-semibold text-gray-800 mb-2">Search Database</h3>
                <p className="text-sm text-gray-600">
                  Browse all reported found items
                </p>
              </div>

              <div className="bg-white p-6 rounded-xl shadow-md">
                <div className="w-12 h-12 rounded-lg flex items-center justify-center mb-4" style={{ backgroundColor: "#e8f4fa" }}>
                  <Package size={24} style={{ color: "#54a5d5" }} />
                </div>
                <h3 className="font-semibold text-gray-800 mb-2">Help Others</h3>
                <p className="text-sm text-gray-600">
                  Report items you've found around campus
                </p>
              </div>
            </div>

            <AchievementsSection userId={profile.userId} />
          </div>
        </main>
      </div>

      {/* Forms */}
      {activeForm === "claim" && (
        <ClaimItemForm
          onClose={() => setActiveForm(null)}
          onSubmit={(data) => handleFormSubmit(data, "claim")}
        />
      )}
      {activeForm === "found" && (
        <ReportFoundItemForm
          onClose={() => setActiveForm(null)}
          onSubmit={(data) => handleFormSubmit(data, "found")}
        />
      )}
      {activeForm === "lost" && (
        <ReportLostItemForm
          onClose={() => setActiveForm(null)}
          onSubmit={(data) => handleFormSubmit(data, "lost")}
          onClaimItem={(itemId) => {
            setActiveForm(null);
            setTimeout(() => setActiveForm("claim"), 50);
          }}
        />
      )}

      {/* Profile Edit Modal */}
      {isEditingProfile && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-800">Edit Profile</h2>
              <button
                onClick={() => setIsEditingProfile(false)}
                className="text-gray-400 hover:text-gray-600 transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            {/* Profile Picture Upload */}
            <div className="flex flex-col items-center mb-6">
              <div className="relative mb-4">
                {profile?.profilePictureUrl ? (
                  <img
                    src={profile.profilePictureUrl}
                    alt="Profile"
                    className="w-32 h-32 rounded-full object-cover border-4 border-[#54a5d5]"
                  />
                ) : (
                  <div className="w-32 h-32 rounded-full border-4 border-[#54a5d5] flex items-center justify-center" style={{ backgroundColor: "#e8f4fa" }}>
                    <User size={48} style={{ color: "#54a5d5" }} />
                  </div>
                )}
                {uploadingImage && (
                  <div className="absolute inset-0 bg-black/50 rounded-full flex items-center justify-center">
                    <Upload size={32} className="animate-spin text-white" />
                  </div>
                )}
              </div>

              <label
                htmlFor="profile-picture-upload"
                className="px-6 py-2 bg-[#54a5d5] text-white rounded-lg cursor-pointer hover:bg-[#FF746C] transition-all inline-flex items-center gap-2"
              >
                <Camera size={20} />
                <span>{profile?.profilePictureUrl ? "Change Photo" : "Upload Photo"}</span>
              </label>
              <input
                id="profile-picture-upload"
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="hidden"
                disabled={uploadingImage}
              />
              <p className="text-xs text-gray-500 mt-2">Max 5MB (JPG, PNG)</p>
            </div>

            {/* Full Name Input */}
            <div className="mb-6">
              <label htmlFor="edit-fullname" className="block text-sm font-medium text-gray-700 mb-2">
                Full Name
              </label>
              <input
                id="edit-fullname"
                type="text"
                value={editFullName}
                onChange={(e) => setEditFullName(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5] focus:border-transparent"
                placeholder="Enter your full name"
              />
            </div>

            {/* Email (Read-only) */}
            <div className="mb-6">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email
              </label>
              <input
                type="email"
                value={profile?.email || ""}
                disabled
                className="w-full px-4 py-3 border border-gray-300 rounded-lg bg-gray-100 text-gray-500 cursor-not-allowed"
              />
              <p className="text-xs text-gray-500 mt-1">Email cannot be changed</p>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                onClick={() => setIsEditingProfile(false)}
                className="flex-1 px-4 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-[#FF746C] hover:text-white hover:border-[#FF746C] transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveProfile}
                className="flex-1 px-4 py-3 bg-[#54a5d5] text-white rounded-lg hover:bg-[#FF746C] transition-all"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}