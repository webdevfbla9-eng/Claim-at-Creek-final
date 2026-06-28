import { useState, useEffect } from "react";
import { useNavigate } from "react-router";
import { Home, Search as SearchIcon, Package, Info } from "lucide-react";
import { ImageWithFallback } from "../components/figma/ImageWithFallback";
import logoImg from "../../imports/bear_2.png";
import ClaimItemForm from "../components/ClaimItemForm";
import NotificationBell from "../components/NotificationBell";
import { toast } from "sonner";
import { supabase } from "../utils/supabase";
import { projectId, publicAnonKey } from "../../../utils/supabase/info";

interface LostItem {
  id: string;
  name: string;
  image: string;
  dateFound: string;
  color: string;
  location: string;
  itemType: string;
  description: string;
}

export default function SearchPage() {
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedColor, setSelectedColor] = useState("");
  const [selectedLocation, setSelectedLocation] = useState("");
  const [selectedType, setSelectedType] = useState("");
  const [selectedItem, setSelectedItem] = useState<LostItem | null>(null);
  const [items, setItems] = useState<LostItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showClaimForm, setShowClaimForm] = useState(false);
  const [user, setUser] = useState<any>(null);

  // Extract color from description text
  const extractColor = (description: string): string => {
    const colorKeywords = [
      'black', 'white', 'blue', 'red', 'green', 'yellow', 'orange', 
      'purple', 'pink', 'brown', 'gray', 'grey', 'silver', 'gold',
      'beige', 'navy', 'turquoise', 'maroon', 'tan', 'cream'
    ];
    
    const lowerDesc = description.toLowerCase();
    for (const color of colorKeywords) {
      if (lowerDesc.includes(color)) {
        return color.charAt(0).toUpperCase() + color.slice(1);
      }
    }
    return 'Unknown';
  };

  useEffect(() => {
    const checkAuth = async () => {
      const { data: { session }, error } = await supabase.auth.getSession();
      
      if (error) {
        console.error("Authentication error:", error);
        toast.error("Authentication error occurred");
        navigate("/");
        return;
      }

      if (!session) {
        // No session exists - user is not logged in
        navigate("/");
        return;
      }

      // Fetch approved items
      await fetchApprovedItems(session.access_token);
      setUser(session.user);
    };

    checkAuth();
  }, [navigate]);

  const fetchApprovedItems = async (accessToken: string) => {
    try {
      console.log('🔍 Search Page - Fetching found items...');
      
      const response = await fetch(
        `https://${projectId}.supabase.co/functions/v1/make-server-c1a1da00/found-items`,
        {
          headers: {
            'Authorization': `Bearer ${publicAnonKey}`,
          },
        }
      );

      const result = await response.json();

      console.log('📦 Search Page - Server response:', result);

      if (!response.ok) {
        console.error("Error fetching items:", result);
        toast.error("Failed to load items");
        return;
      }

      // Log all items before filtering
      console.log('Total items from server:', result.items?.length || 0);
      console.log('All items:', result.items);

      // Filter only approved items and convert to display format
      const approvedItems = (result.items || [])
        .filter((item: any) => {
          console.log(`Item ${item.id}: approved=${item.approved}`);
          return item.approved === true;
        })
        .map((item: any) => ({
          id: item.id,
          name: item.item_name,
          image: item.image_url || 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=400',
          dateFound: new Date(item.created_at).toLocaleDateString('en-US', { 
            year: 'numeric', 
            month: 'long', 
            day: 'numeric' 
          }),
          color: item.color || extractColor(item.item_description), // Use color field or extract from description
          location: item.found_location,
          itemType: item.item_type,
          description: item.item_description,
        }));

      console.log('✅ Search Page - Approved items to display:', approvedItems.length);
      console.log('Approved items:', approvedItems);

      setItems(approvedItems);
    } catch (error: any) {
      console.error("Error fetching approved items:", error);
      toast.error("Failed to load items");
    } finally {
      setLoading(false);
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesColor = !selectedColor || item.color === selectedColor;
    const matchesLocation = !selectedLocation || item.location === selectedLocation;
    const matchesType = !selectedType || item.itemType === selectedType;
    return matchesSearch && matchesColor && matchesLocation && matchesType;
  });

  return (
    <div
      className="min-h-screen"
      style={{
        background: "linear-gradient(to bottom, #54a5d5 0%, #27438a 100%)",
      }}
    >
      {/* Header */}
      <header className="sticky top-0 z-40 shadow-md" style={{ backgroundColor: "#54a5d5" }}>
        <div className="flex items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <ImageWithFallback src={logoImg} alt="Claim at Creek logo" className="h-10 w-auto object-contain" />
            <h1 className="text-2xl font-bold text-white">Claim at Creek</h1>
          </div>
          
          <div className="flex items-center gap-3">
            <NotificationBell />
            <button
              onClick={() => navigate("/student/dashboard")}
              className="flex items-center gap-2 px-4 py-2 text-white hover:bg-[#FF746C] rounded-lg transition-colors"
            >
              <Home size={20} />
              <span>Home</span>
            </button>
            <button
              onClick={() => navigate("/student/search")}
              className="flex items-center gap-2 px-4 py-2 bg-white/20 text-white rounded-lg"
            >
              <SearchIcon size={20} />
              <span>Search</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="p-8">
        <div className="max-w-7xl mx-auto">
          {/* Search Bar */}
          <div className="mb-8">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-6 shadow-lg">
              <div className="flex items-center gap-4 mb-6">
                <SearchIcon size={24} className="text-white" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search for lost items..."
                  className="flex-1 bg-white/20 backdrop-blur-sm text-white placeholder-white/70 px-4 py-3 rounded-lg focus:outline-none focus:ring-2 focus:ring-white/50"
                />
              </div>

              {/* Filters */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-white text-sm mb-2">Color</label>
                  <select
                    value={selectedColor}
                    onChange={(e) => setSelectedColor(e.target.value)}
                    className="w-full bg-white/20 backdrop-blur-sm text-white px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-white/50"
                  >
                    <option value="" className="text-gray-800">All Colors</option>
                    <option value="Blue" className="text-gray-800">Blue</option>
                    <option value="Black" className="text-gray-800">Black</option>
                    <option value="Red" className="text-gray-800">Red</option>
                    <option value="Silver" className="text-gray-800">Silver</option>
                    <option value="Green" className="text-gray-800">Green</option>
                    <option value="White" className="text-gray-800">White</option>
                  </select>
                </div>

                <div>
                  <label className="block text-white text-sm mb-2">Location Found</label>
                  <select
                    value={selectedLocation}
                    onChange={(e) => setSelectedLocation(e.target.value)}
                    className="w-full bg-white/20 backdrop-blur-sm text-white px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-white/50"
                  >
                    <option value="" className="text-gray-800">All Locations</option>
                    <option value="West" className="text-gray-800">West</option>
                    <option value="East" className="text-gray-800">East</option>
                    <option value="IC" className="text-gray-800">IC</option>
                    <option value="Fine Arts" className="text-gray-800">Fine Arts</option>
                  </select>
                </div>

                <div>
                  <label className="block text-white text-sm mb-2">Item Type</label>
                  <select
                    value={selectedType}
                    onChange={(e) => setSelectedType(e.target.value)}
                    className="w-full bg-white/20 backdrop-blur-sm text-white px-4 py-2 rounded-lg focus:outline-none focus:ring-2 focus:ring-white/50"
                  >
                    <option value="" className="text-gray-800">All Types</option>
                    <option value="Electronics" className="text-gray-800">Electronics</option>
                    <option value="Clothing" className="text-gray-800">Clothing</option>
                    <option value="Accessories" className="text-gray-800">Accessories</option>
                    <option value="School Supplies" className="text-gray-800">School Supplies</option>
                    <option value="Other" className="text-gray-800">Other</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Items Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {loading ? (
              <div className="col-span-full text-center py-16">
                <Package size={64} className="mx-auto mb-4 text-white/50 animate-pulse" />
                <p className="text-white text-xl">Loading items...</p>
              </div>
            ) : (
              filteredItems.map((item) => (
                <div
                  key={item.id}
                  className="bg-white/10 backdrop-blur-md rounded-2xl overflow-hidden shadow-lg hover:shadow-2xl transition-all hover:scale-105"
                >
                  <div className="aspect-square overflow-hidden bg-white/5">
                    <ImageWithFallback
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-contain p-4"
                    />
                  </div>
                  <div className="p-4 text-center">
                    <h3 className="text-white font-semibold text-lg mb-2">{item.name}</h3>
                    <p className="text-white/80 text-sm mb-1">📍 {item.location}</p>
                    <p className="text-white/70 text-xs mb-4">{item.dateFound}</p>
                    
                    <div className="flex gap-2">
                      <button
                        onClick={() => setSelectedItem(item)}
                        className="flex-1 flex items-center justify-center gap-2 py-2 bg-white/20 hover:bg-[#FF746C] text-white rounded-lg transition-colors"
                      >
                        <Info size={16} />
                        <span className="text-sm">More Info</span>
                      </button>
                      <button
                        className="flex-1 py-2 bg-[#54a5d5] text-white font-medium rounded-lg transition-all hover:bg-[#FF746C]"
                        onClick={() => setShowClaimForm(true)}
                      >
                        Claim
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {filteredItems.length === 0 && !loading && (
            <div className="text-center py-16">
              <p className="text-white text-xl">No items found matching your criteria</p>
              <p className="text-white/70 mt-2">Try adjusting your filters</p>
            </div>
          )}
        </div>
      </div>

      {/* More Info Modal */}
      {selectedItem && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="h-80 overflow-hidden bg-gray-100 flex items-center justify-center">
              <ImageWithFallback
                src={selectedItem.image}
                alt={selectedItem.name}
                className="w-full h-full object-contain p-6"
              />
            </div>
            <div className="p-6">
              <h2 className="text-2xl font-bold text-gray-800 mb-4">{selectedItem.name}</h2>
              
              <div className="grid grid-cols-2 gap-4 mb-6">
                <div>
                  <p className="text-sm text-gray-600 mb-1">Color</p>
                  <p className="font-medium text-gray-800">{selectedItem.color}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 mb-1">Location Found</p>
                  <p className="font-medium text-gray-800">{selectedItem.location}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 mb-1">Item Type</p>
                  <p className="font-medium text-gray-800">{selectedItem.itemType}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 mb-1">Date Found</p>
                  <p className="font-medium text-gray-800">{selectedItem.dateFound}</p>
                </div>
              </div>

              <div className="mb-6">
                <p className="text-sm text-gray-600 mb-2">Description</p>
                <p className="text-gray-800">{selectedItem.description}</p>
              </div>

              <div className="flex gap-4">
                <button
                  onClick={() => setSelectedItem(null)}
                  className="flex-1 py-3 border border-gray-300 text-gray-700 font-medium rounded-lg hover:bg-[#FF746C] hover:text-white hover:border-[#FF746C] transition-colors"
                >
                  Close
                </button>
                <button
                  className="flex-1 py-3 bg-[#54a5d5] text-white font-medium rounded-lg transition-all hover:bg-[#FF746C]"
                  onClick={() => setShowClaimForm(true)}
                >
                  Claim This Item
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Claim Form Modal */}
      {showClaimForm && user && (
        <ClaimItemForm
          onClose={() => setShowClaimForm(false)}
          onSubmit={async (data) => {
            try {
              // Submit claim to server
              const response = await fetch(
                `https://${projectId}.supabase.co/functions/v1/make-server-c1a1da00/item-claims`,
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
                    user_id: user.id,
                  }),
                }
              );

              const result = await response.json();

              if (!response.ok) {
                console.error('Error submitting claim:', result);
                toast.error(result.error || 'Failed to submit claim');
                return;
              }

              console.log('✅ Claim submitted successfully:', result);
              toast.success('Claim submitted successfully!');
              setShowClaimForm(false);
            } catch (error: any) {
              console.error('Error submitting claim:', error);
              toast.error('Failed to submit claim. Please try again.');
            }
          }}
        />
      )}
    </div>
  );
}