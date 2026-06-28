import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { Package, CheckCircle, XCircle, BarChart3, TrendingUp, User } from "lucide-react";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import logoImg from "../../imports/bear_2-1.png";
import { toast } from "sonner";
import { supabase } from "../utils/supabase";
import { projectId, publicAnonKey } from "../../../utils/supabase/info";

interface UserProfile {
  userId: string;
  email: string;
  fullName: string;
  role: string;
}

interface PendingSubmission {
  id: string;
  type: "found" | "lost" | "claim";
  reporter_name?: string;
  claimant_name?: string;
  reporter_email?: string;
  claimant_email?: string;
  phone_number: string;
  item_name?: string;
  item_id?: string;
  found_location?: string;
  lost_location?: string;
  item_description: string;
  item_type?: string;
  date_lost?: string;
  image_url?: string | null;
  reported_by?: string;
  submitted_by?: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const [submissions, setSubmissions] = useState<PendingSubmission[]>([]);
  const [activeTab, setActiveTab] = useState<"pending" | "all" | "analytics">("pending");
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchUserProfile = async () => {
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

      const user = session.user;
      
      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", user.id)
        .single();
      
      if (profileError) {
        console.error("Profile fetch error:", profileError);
        toast.error("Failed to fetch user profile details");
        navigate("/");
        return;
      }

      // Check if user is admin
      if (profileData.role !== "admin") {
        toast.error("Access denied. Admin privileges required.");
        navigate("/dashboard");
        return;
      }

      setUserProfile({
        userId: user.id,
        email: user.email || "",
        fullName: profileData?.full_name || "",
        role: profileData?.role || "",
      });

      // Fetch pending submissions
      await fetchPendingItems(session.access_token);
    };

    fetchUserProfile();
  }, [navigate]);

  // Real-time subscription for automatic updates
  useEffect(() => {
    console.log('🔔 Setting up real-time subscriptions...');

    // Subscribe to found_items changes
    const foundItemsSubscription = supabase
      .channel('found_items_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'found_items' },
        (payload) => {
          console.log('🔔 Found item change detected:', payload);
          // Refresh the list when any change happens
          supabase.auth.getSession().then(({ data: { session } }) => {
            if (session) {
              fetchPendingItems(session.access_token);
            }
          });
        }
      )
      .subscribe();

    // Subscribe to lost_items changes
    const lostItemsSubscription = supabase
      .channel('lost_items_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'lost_items' },
        (payload) => {
          console.log('🔔 Lost item change detected:', payload);
          supabase.auth.getSession().then(({ data: { session } }) => {
            if (session) {
              fetchPendingItems(session.access_token);
            }
          });
        }
      )
      .subscribe();

    // Subscribe to claim_items changes
    const claimItemsSubscription = supabase
      .channel('claim_items_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'claim_items' },
        (payload) => {
          console.log('🔔 Claim item change detected:', payload);
          supabase.auth.getSession().then(({ data: { session } }) => {
            if (session) {
              fetchPendingItems(session.access_token);
            }
          });
        }
      )
      .subscribe();

    // Cleanup subscriptions on unmount
    return () => {
      console.log('🔕 Cleaning up real-time subscriptions...');
      foundItemsSubscription.unsubscribe();
      lostItemsSubscription.unsubscribe();
      claimItemsSubscription.unsubscribe();
    };
  }, []);

  const fetchPendingItems = async (accessToken: string) => {
    try {
      console.log('🔍 Admin Dashboard - Starting fetch...');
      
      // Fetch found items, lost items, and claims
      const [foundResponse, lostResponse, claimsResponse] = await Promise.all([
        fetch(
          `https://${projectId}.supabase.co/functions/v1/make-server-c1a1da00/found-items`,
          {
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
            },
          }
        ),
        fetch(
          `https://${projectId}.supabase.co/functions/v1/make-server-c1a1da00/lost-items`,
          {
            headers: {
              'Authorization': `Bearer ${publicAnonKey}`,
            },
          }
        ),
        fetch(
          `https://${projectId}.supabase.co/functions/v1/make-server-c1a1da00/item-claims`,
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

      console.log('📦 Admin - Raw data received:');
      console.log('Found items response:', foundResult);
      console.log('Lost items response:', lostResult);
      console.log('Claims response:', claimsResult);

      if (!foundResponse.ok) {
        console.error("Error fetching found items:", foundResult);
      }

      if (!lostResponse.ok) {
        console.error("Error fetching lost items:", lostResult);
      }

      if (!claimsResponse.ok) {
        console.error("Error fetching claims:", claimsResult);
      }

      // Combine and mark with type
      const foundItems = (foundResult.items || []).map((item: any) => ({
        ...item,
        type: 'found' as const,
        // Convert approved boolean to status for consistent handling
        status: item.approved === true ? 'approved' : (item.rejected_at ? 'rejected' : 'pending'),
      }));

      const lostItems = (lostResult.items || []).map((item: any) => ({
        ...item,
        type: 'lost' as const,
      }));

      const claimItems = (claimsResult.claims || []).map((claim: any) => ({
        ...claim,
        type: 'claim' as const,
      }));

      const allSubmissions = [...foundItems, ...lostItems, ...claimItems].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );

      console.log('✅ Admin Dashboard - Final combined data:');
      console.log('Found items:', foundItems);
      console.log('Lost items:', lostItems);
      console.log('Claims:', claimItems);
      console.log('TOTAL submissions to display:', allSubmissions.length);

      setSubmissions(allSubmissions);
    } catch (error: any) {
      console.error("Error fetching pending items:", error);
      toast.error("Failed to load pending items");
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (id: string, type: "found" | "lost" | "claim") => {
    try {
      console.log("🔄 ============ APPROVE START ============");
      console.log("📋 Row ID:", id);
      console.log("📋 Type:", type);
      
      // Step A — Ensure Admin is Logged In
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      
      if (sessionError || !session) {
        console.error("❌ Not logged in");
        toast.error("Please log in again");
        return;
      }

      console.log("✅ Admin logged in:", session.user.email);

      // Step B — Update the approved column using the row id
      if (type === "found") {
        console.log("📤 Updating found_items table...");
        console.log("   SET approved = true");
        console.log("   WHERE id =", id);
        
        const { error } = await supabase
          .from('found_items')
          .update({ approved: true })
          .eq('id', id);

        if (error) {
          console.error("❌ Database error:", error);
          toast.error("Failed to approve: " + error.message);
          return;
        }
      } else if (type === "lost") {
        const { error } = await supabase
          .from('lost_items')
          .update({ status: 'approved' })
          .eq('id', id);

        if (error) {
          console.error("❌ Database error:", error);
          toast.error("Failed to approve: " + error.message);
          return;
        }
      } else if (type === "claim") {
        const { error } = await supabase
          .from('claim_items')
          .update({ status: 'approved' })
          .eq('id', id);

        if (error) {
          console.error("❌ Database error:", error);
          toast.error("Failed to approve: " + error.message);
          return;
        }
      }

      console.log("✅ ============ APPROVED! ============");

      // Update local state
      setSubmissions((prev) =>
        prev.map((sub) => (sub.id === id ? { ...sub, status: "approved" } : sub))
      );
      
      toast.success("Item approved successfully!");
      
      // Refresh the list
      await fetchPendingItems(session.access_token);
    } catch (error: any) {
      console.error("❌ Exception:", error);
      toast.error("Failed to approve item");
    }
  };

  const handleReject = async (id: string, type: "found" | "lost" | "claim") => {
    try {
      console.log("🔄 Rejecting item:", id, "Type:", type);
      
      // Direct database update - let RLS policies handle authorization
      if (type === "found") {
        const { error } = await supabase
          .from('found_items')
          .update({ 
            approved: false,
            rejected_at: new Date().toISOString()
          })
          .eq('id', id);

        if (error) {
          console.error("❌ Error:", error);
          toast.error("Failed to reject item");
          return;
        }
      } else if (type === "lost") {
        const { error } = await supabase
          .from('lost_items')
          .update({ 
            status: 'rejected',
            rejected_at: new Date().toISOString()
          })
          .eq('id', id);

        if (error) {
          console.error("❌ Error:", error);
          toast.error("Failed to reject item");
          return;
        }
      } else if (type === "claim") {
        const { error } = await supabase
          .from('claim_items')
          .update({ 
            status: 'rejected',
            rejected_at: new Date().toISOString()
          })
          .eq('id', id);

        if (error) {
          console.error("❌ Error:", error);
          toast.error("Failed to reject item");
          return;
        }
      }

      console.log("✅ Success!");

      setSubmissions((prev) =>
        prev.map((sub) => (sub.id === id ? { ...sub, status: "rejected" } : sub))
      );
      
      toast.success("Item rejected successfully!");
      
      // Refresh the list
      const { data: { session } } = await supabase.auth.getSession();
      if (session) {
        await fetchPendingItems(session.access_token);
      }
    } catch (error: any) {
      console.error("❌ Error rejecting item:", error);
      toast.error("Failed to reject item");
    }
  };

  const pendingCount = submissions.filter((s) => s.status === "pending").length;
  const approvedCount = submissions.filter((s) => s.status === "approved").length;
  const rejectedCount = submissions.filter((s) => s.status === "rejected").length;

  const getTypeColor = (type: string) => {
    switch (type) {
      case "claim":
        return "bg-blue-100 text-blue-800";
      case "found":
        return "bg-green-100 text-green-800";
      case "lost":
        return "bg-orange-100 text-orange-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getTypeBadge = (type: string) => {
    return type.charAt(0).toUpperCase() + type.slice(1);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "approved":
        return "bg-green-100 text-green-800";
      case "rejected":
        return "bg-red-100 text-red-800";
      default:
        return "bg-gray-100 text-gray-800";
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

  return (
    <div
      className="min-h-screen"
      style={{
        background: "linear-gradient(to bottom, #54a5d5 0%, #27438a 100%)",
      }}
    >
      {/* Header */}
      <header className="sticky top-0 z-40 shadow-md" style={{ backgroundColor: "#54a5d5" }}>
        <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <ImageWithFallback src={logoImg} alt="Claim at Creek logo" className="h-8 w-auto object-contain" />
            <h1 className="text-lg sm:text-2xl font-bold text-white">
              <span className="hidden sm:inline">Admin Dashboard - Claim at Creek</span>
              <span className="sm:hidden">Admin Dashboard</span>
            </h1>
          </div>
          
          <button
            onClick={handleLogout}
            className="px-3 sm:px-4 py-2 bg-white/20 hover:bg-[#FF746C] text-white rounded-lg transition-colors text-sm sm:text-base"
          >
            Logout
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="p-4 sm:p-8">
        <div className="max-w-7xl mx-auto">
          {/* Stats Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 mb-6 sm:mb-8">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5 sm:p-6 shadow-lg">
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg flex items-center justify-center" style={{ backgroundColor: "#54a5d5" }}>
                  <Package size={20} className="text-white sm:w-6 sm:h-6" />
                </div>
                <span className="text-2xl sm:text-3xl font-bold text-white">{pendingCount}</span>
              </div>
              <h3 className="text-white font-semibold text-sm sm:text-base">Pending Approvals</h3>
              <p className="text-white/70 text-xs sm:text-sm">Awaiting review</p>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5 sm:p-6 shadow-lg">
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-green-500 flex items-center justify-center">
                  <CheckCircle size={20} className="text-white sm:w-6 sm:h-6" />
                </div>
                <span className="text-2xl sm:text-3xl font-bold text-white">{approvedCount}</span>
              </div>
              <h3 className="text-white font-semibold text-sm sm:text-base">Approved Items</h3>
              <p className="text-white/70 text-xs sm:text-sm">This session</p>
            </div>

            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-5 sm:p-6 shadow-lg">
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <div className="w-10 h-10 sm:w-12 sm:h-12 rounded-lg bg-red-500 flex items-center justify-center">
                  <XCircle size={20} className="text-white sm:w-6 sm:h-6" />
                </div>
                <span className="text-2xl sm:text-3xl font-bold text-white">{rejectedCount}</span>
              </div>
              <h3 className="text-white font-semibold text-sm sm:text-base">Rejected Items</h3>
              <p className="text-white/70 text-xs sm:text-sm">This session</p>
            </div>
          </div>

          {/* Tabs */}
          <div className="bg-white/10 backdrop-blur-md rounded-2xl overflow-hidden shadow-lg">
            <div className="flex border-b border-white/20 overflow-x-auto">
              <button
                onClick={() => setActiveTab("pending")}
                className={`flex-1 py-3 sm:py-4 px-3 sm:px-6 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
                  activeTab === "pending"
                    ? "bg-white/20 text-white"
                    : "text-white/70 hover:bg-[#FF746C] hover:text-white"
                }`}
              >
                <span className="hidden sm:inline">Pending Approvals</span>
                <span className="sm:hidden">Pending</span>
              </button>
              <button
                onClick={() => setActiveTab("all")}
                className={`flex-1 py-3 sm:py-4 px-3 sm:px-6 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
                  activeTab === "all"
                    ? "bg-white/20 text-white"
                    : "text-white/70 hover:bg-[#FF746C] hover:text-white"
                }`}
              >
                All Items
              </button>
              <button
                onClick={() => setActiveTab("analytics")}
                className={`flex-1 py-3 sm:py-4 px-3 sm:px-6 font-medium transition-colors text-sm sm:text-base whitespace-nowrap ${
                  activeTab === "analytics"
                    ? "bg-white/20 text-white"
                    : "text-white/70 hover:bg-[#FF746C] hover:text-white"
                }`}
              >
                Analytics
              </button>
            </div>

            {/* Pending Approvals Tab */}
            {activeTab === "pending" && (
              <div className="p-4 sm:p-6">
                {loading ? (
                  <div className="text-center py-12">
                    <Package size={48} className="mx-auto mb-4 text-white/50 animate-pulse sm:w-16 sm:h-16" />
                    <p className="text-white text-base sm:text-lg">Loading submissions...</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {submissions
                      .filter((sub) => sub.status === "pending")
                      .map((submission) => (
                        <div
                          key={submission.id}
                          className="bg-white/10 backdrop-blur-sm rounded-xl p-4 sm:p-6 hover:bg-white/15 transition-all"
                        >
                          <div className="flex flex-col sm:flex-row items-start gap-4 mb-4">
                            {/* Image thumbnail if available */}
                            {submission.image_url && (
                              <div className="flex-shrink-0 w-full sm:w-24">
                                <img
                                  src={submission.image_url}
                                  alt={submission.type === "claim" ? "Claim" : submission.item_name || "Item"}
                                  className="w-full sm:w-24 h-48 sm:h-24 object-cover rounded-lg"
                                />
                              </div>
                            )}
                            
                            <div className="flex-1 w-full">
                              <div className="flex flex-wrap items-center gap-2 mb-3">
                                <h3 className="text-white font-semibold text-base sm:text-lg">
                                  {submission.type === "claim" ? `Claim: ${submission.item_type || "Unknown Type"}` : submission.item_name}
                                </h3>
                                <span
                                  className={`px-2 sm:px-3 py-1 rounded-full text-xs font-medium ${getTypeColor(
                                    submission.type
                                  )}`}
                                >
                                  {getTypeBadge(submission.type)}
                                </span>
                                <span
                                  className={`px-2 sm:px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(
                                    submission.status
                                  )}`}
                                >
                                  {submission.status.charAt(0).toUpperCase() + submission.status.slice(1)}
                                </span>
                              </div>
                              <p className="text-white/70 text-sm mb-3">
                                {submission.item_description}
                              </p>
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                                <div>
                                  <p className="text-white/60 text-xs">Submitted by</p>
                                  <p className="text-white font-medium text-sm">
                                    {submission.type === "claim" ? submission.claimant_name : submission.reporter_name}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-white/60 text-xs">Email</p>
                                  <p className="text-white font-medium text-sm break-all">
                                    {submission.type === "claim" ? submission.claimant_email : submission.reporter_email}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-white/60 text-xs">Phone</p>
                                  <p className="text-white font-medium text-sm">
                                    {submission.phone_number}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-white/60 text-xs">Location</p>
                                  <p className="text-white font-medium text-sm">
                                    {submission.found_location || submission.lost_location || "N/A"}
                                  </p>
                                </div>
                                {submission.item_type && (
                                  <div>
                                    <p className="text-white/60 text-xs">Item Type</p>
                                    <p className="text-white font-medium text-sm">
                                      {submission.item_type}
                                    </p>
                                  </div>
                                )}
                                <div>
                                  <p className="text-white/60 text-xs">{submission.type === "claim" ? "Date Lost" : "Date Submitted"}</p>
                                  <p className="text-white font-medium text-sm">
                                    {submission.type === "claim" && submission.date_lost 
                                      ? submission.date_lost 
                                      : new Date(submission.created_at).toLocaleDateString()}
                                  </p>
                                </div>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                            <button
                              onClick={() => handleApprove(submission.id, submission.type)}
                              className="flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg transition-colors text-sm sm:text-base w-full sm:w-auto"
                            >
                              <CheckCircle size={18} />
                              <span>Approve</span>
                            </button>
                            <button
                              onClick={() => handleReject(submission.id, submission.type)}
                              className="flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors text-sm sm:text-base w-full sm:w-auto"
                            >
                              <XCircle size={18} />
                              <span>Reject</span>
                            </button>
                          </div>
                        </div>
                      ))}

                    {submissions.filter((sub) => sub.status === "pending").length === 0 && (
                      <div className="text-center py-12">
                        <CheckCircle size={48} className="mx-auto mb-4 text-white/50 sm:w-16 sm:h-16" />
                        <p className="text-white text-base sm:text-lg">All caught up!</p>
                        <p className="text-white/70 text-sm">No pending approvals at the moment</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* All Items Tab */}
            {activeTab === "all" && (
              <div className="p-4 sm:p-6">
                <div className="space-y-4">
                  {submissions
                    .map((submission) => (
                      <div
                        key={submission.id}
                        className="bg-white/10 backdrop-blur-sm rounded-xl p-4 sm:p-6 hover:bg-white/15 transition-all"
                      >
                        <div className="flex flex-col sm:flex-row items-start gap-4 mb-4">
                          {/* Image thumbnail if available */}
                          {submission.image_url && (
                            <div className="flex-shrink-0 w-full sm:w-24">
                              <img
                                src={submission.image_url}
                                alt={submission.type === "claim" ? "Claim" : submission.item_name || "Item"}
                                className="w-full sm:w-24 h-48 sm:h-24 object-cover rounded-lg"
                              />
                            </div>
                          )}
                          
                          <div className="flex-1 w-full">
                            <div className="flex flex-wrap items-center gap-2 mb-3">
                              <h3 className="text-white font-semibold text-base sm:text-lg">
                                {submission.type === "claim" ? `Claim: ${submission.item_type || "Unknown Type"}` : submission.item_name}
                              </h3>
                              <span
                                className={`px-2 sm:px-3 py-1 rounded-full text-xs font-medium ${getTypeColor(
                                  submission.type
                                )}`}
                              >
                                {getTypeBadge(submission.type)}
                              </span>
                              <span
                                className={`px-2 sm:px-3 py-1 rounded-full text-xs font-medium ${getStatusColor(
                                  submission.status
                                )}`}
                              >
                                {submission.status.charAt(0).toUpperCase() + submission.status.slice(1)}
                              </span>
                            </div>
                            <p className="text-white/70 text-sm mb-3">
                              {submission.item_description}
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
                              <div>
                                <p className="text-white/60 text-xs">Submitted by</p>
                                <p className="text-white font-medium text-sm">
                                  {submission.type === "claim" ? submission.claimant_name : submission.reporter_name}
                                </p>
                              </div>
                              <div>
                                <p className="text-white/60 text-xs">Email</p>
                                <p className="text-white font-medium text-sm break-all">
                                  {submission.type === "claim" ? submission.claimant_email : submission.reporter_email}
                                </p>
                              </div>
                              <div>
                                <p className="text-white/60 text-xs">Phone</p>
                                <p className="text-white font-medium text-sm">
                                  {submission.phone_number}
                                </p>
                              </div>
                              <div>
                                <p className="text-white/60 text-xs">Location</p>
                                <p className="text-white font-medium text-sm">
                                  {submission.found_location || submission.lost_location || "N/A"}
                                </p>
                              </div>
                              {submission.item_type && (
                                <div>
                                  <p className="text-white/60 text-xs">Item Type</p>
                                  <p className="text-white font-medium text-sm">
                                    {submission.item_type}
                                  </p>
                                </div>
                              )}
                              <div>
                                <p className="text-white/60 text-xs">{submission.type === "claim" ? "Date Lost" : "Date Submitted"}</p>
                                <p className="text-white font-medium text-sm">
                                  {submission.type === "claim" && submission.date_lost 
                                    ? submission.date_lost 
                                    : new Date(submission.created_at).toLocaleDateString()}
                                </p>
                              </div>
                            </div>
                          </div>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2 sm:gap-3">
                          <button
                            onClick={() => handleApprove(submission.id, submission.type)}
                            className="flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-green-500 hover:bg-green-600 text-white rounded-lg transition-colors text-sm sm:text-base w-full sm:w-auto"
                          >
                            <CheckCircle size={18} />
                            <span>Approve</span>
                          </button>
                          <button
                            onClick={() => handleReject(submission.id, submission.type)}
                            className="flex items-center justify-center gap-2 px-4 py-2.5 sm:py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors text-sm sm:text-base w-full sm:w-auto"
                          >
                            <XCircle size={18} />
                            <span>Reject</span>
                          </button>
                        </div>
                      </div>
                    ))}

                  {submissions.length === 0 && (
                    <div className="text-center py-12">
                      <CheckCircle size={48} className="mx-auto mb-4 text-white/50 sm:w-16 sm:h-16" />
                      <p className="text-white text-base sm:text-lg">All caught up!</p>
                      <p className="text-white/70 text-sm">No pending approvals at the moment</p>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Analytics Tab */}
            {activeTab === "analytics" && (
              <div className="p-4 sm:p-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 mb-4 sm:mb-6">
                  <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 sm:p-6">
                    <div className="flex items-center gap-2 sm:gap-3 mb-4">
                      <BarChart3 size={20} className="text-white sm:w-6 sm:h-6" />
                      <h3 className="text-white font-semibold text-base sm:text-lg">Items by Location</h3>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-white mb-1 text-sm">
                          <span>West Building</span>
                          <span>42%</span>
                        </div>
                        <div className="w-full bg-white/20 rounded-full h-2">
                          <div className="bg-[#54a5d5] h-2 rounded-full" style={{ width: "42%" }}></div>
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-white mb-1 text-sm">
                          <span>East Building</span>
                          <span>28%</span>
                        </div>
                        <div className="w-full bg-white/20 rounded-full h-2">
                          <div className="bg-[#54a5d5] h-2 rounded-full" style={{ width: "28%" }}></div>
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-white mb-1 text-sm">
                          <span>IC</span>
                          <span>18%</span>
                        </div>
                        <div className="w-full bg-white/20 rounded-full h-2">
                          <div className="bg-[#54a5d5] h-2 rounded-full" style={{ width: "18%" }}></div>
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-white mb-1 text-sm">
                          <span>Fine Arts</span>
                          <span>12%</span>
                        </div>
                        <div className="w-full bg-white/20 rounded-full h-2">
                          <div className="bg-[#54a5d5] h-2 rounded-full" style={{ width: "12%" }}></div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 sm:p-6">
                    <div className="flex items-center gap-2 sm:gap-3 mb-4">
                      <TrendingUp size={20} className="text-white sm:w-6 sm:h-6" />
                      <h3 className="text-white font-semibold text-base sm:text-lg">Item Categories</h3>
                    </div>
                    <div className="space-y-3">
                      <div>
                        <div className="flex justify-between text-white mb-1 text-sm">
                          <span>Electronics</span>
                          <span>35%</span>
                        </div>
                        <div className="w-full bg-white/20 rounded-full h-2">
                          <div className="bg-green-400 h-2 rounded-full" style={{ width: "35%" }}></div>
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-white mb-1 text-sm">
                          <span>Clothing</span>
                          <span>25%</span>
                        </div>
                        <div className="w-full bg-white/20 rounded-full h-2">
                          <div className="bg-green-400 h-2 rounded-full" style={{ width: "25%" }}></div>
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-white mb-1 text-sm">
                          <span>School Supplies</span>
                          <span>22%</span>
                        </div>
                        <div className="w-full bg-white/20 rounded-full h-2">
                          <div className="bg-green-400 h-2 rounded-full" style={{ width: "22%" }}></div>
                        </div>
                      </div>
                      <div>
                        <div className="flex justify-between text-white mb-1 text-sm">
                          <span>Accessories</span>
                          <span>18%</span>
                        </div>
                        <div className="w-full bg-white/20 rounded-full h-2">
                          <div className="bg-green-400 h-2 rounded-full" style={{ width: "18%" }}></div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-white/10 backdrop-blur-sm rounded-xl p-5 sm:p-6">
                  <h3 className="text-white font-semibold text-base sm:text-lg mb-4">Resolved Items Summary</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
                    <div className="text-center">
                      <div className="text-3xl sm:text-4xl font-bold text-white mb-2">247</div>
                      <p className="text-white/70 text-sm">Total Items Processed</p>
                    </div>
                    <div className="text-center">
                      <div className="text-3xl sm:text-4xl font-bold text-green-400 mb-2">189</div>
                      <p className="text-white/70 text-sm">Successfully Returned</p>
                    </div>
                    <div className="text-center">
                      <div className="text-3xl sm:text-4xl font-bold text-orange-400 mb-2">58</div>
                      <p className="text-white/70 text-sm">Still Available</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}