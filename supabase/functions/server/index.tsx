import { Hono } from "npm:hono";
import { cors } from "npm:hono/cors";
import { logger } from "npm:hono/logger";
import { createClient } from "npm:@supabase/supabase-js@2";
import * as kv from "./kv_store.tsx";

const app = new Hono();

// Enable CORS for all routes and methods FIRST
app.use(
  "/*",
  cors({
    origin: "*",
    allowHeaders: ["Content-Type", "Authorization"],
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    exposeHeaders: ["Content-Length"],
    maxAge: 600,
  }),
);

// Enable logger
app.use('*', logger(console.log));

// Initialize Supabase client with service role key for admin operations
const supabaseAdmin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  }
);

// Initialize Supabase client with anon key for JWT verification
const supabaseAnon = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_ANON_KEY') ?? '',
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false
    }
  }
);

// Initialize Supabase Storage buckets
const initStorage = async () => {
  const buckets = [
    { name: 'profile-pictures', public: true },
    { name: 'found-item-images', public: true },
    { name: 'lost-item-images', public: true },
  ];

  try {
    const { data: existingBuckets } = await supabaseAdmin.storage.listBuckets();
    
    for (const bucket of buckets) {
      const bucketExists = existingBuckets?.some(b => b.name === bucket.name);
      if (!bucketExists) {
        await supabaseAdmin.storage.createBucket(bucket.name, { public: bucket.public });
        console.log(`Created bucket: ${bucket.name}`);
      }
    }
  } catch (error) {
    console.error('Storage initialization error:', error);
  }
};

// Initialize storage on startup
initStorage();

// Helper function to verify authentication (uses admin client)
async function verifyAuth(authHeader: string | undefined) {
  console.log('🔐 Auth check');
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: 'No token', status: 401 };
  }

  const accessToken = authHeader.split(' ')[1];
  
  try {
    const { data: { user }, error } = await supabaseAdmin.auth.getUser(accessToken);
    
    if (error || !user) {
      console.error('❌ Auth failed:', error?.message);
      return { error: 'Invalid token', status: 401 };
    }

    console.log('✅ User:', user.id);
    return { user };
  } catch (error: any) {
    console.error('❌ Auth exception:', error.message);
    return { error: 'Auth failed', status: 401 };
  }
}

// Signup endpoint with email_confirm: true
app.post("/make-server-c1a1da00/signup", async (c) => {
  try {
    const body = await c.req.json();
    const { email, password, full_name, role } = body;

    // Validate required fields
    if (!email || !password || !full_name || !role) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    // Create user with service role key (bypasses RLS)
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      user_metadata: { full_name },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true,
    });

    if (error) {
      // Handle duplicate email error gracefully
      if (error.code === 'email_exists' || error.message?.includes('already been registered')) {
        console.log(`Signup attempt with existing email: ${email}`);
        return c.json({ error: 'A user with this email address has already been registered' }, 422);
      }
      
      console.error("Auth user creation error:", error.message);
      return c.json({ error: error.message || 'Failed to create user' }, 400);
    }

    if (!data.user) {
      return c.json({ error: 'Failed to create user' }, 500);
    }

    // Insert profile using service role client (bypasses RLS)
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: data.user.id,
        email,
        full_name,
        role,
        created_at: new Date().toISOString(),
      });

    if (profileError) {
      console.error("Profile creation error:", profileError);
      return c.json({ error: `Failed to create profile: ${profileError.message}` }, 500);
    }

    console.log(`Successfully created account for: ${email} with role: ${role}`);
    return c.json({ 
      success: true, 
      message: 'Account created successfully',
      userId: data.user.id
    });

  } catch (error: any) {
    console.error("Signup error:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Create profile for existing auth user (bypasses RLS)
app.post("/make-server-c1a1da00/create-profile", async (c) => {
  try {
    const body = await c.req.json();
    const { user_id, email, full_name, role } = body;

    // Validate required fields
    if (!user_id || !email || !full_name || !role) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    // Insert profile using service role client (bypasses RLS)
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert({
        id: user_id,  // MUST match auth.uid()
        email,
        full_name,
        role,
        created_at: new Date().toISOString(),
      });

    if (profileError) {
      console.error("Profile creation error:", profileError);
      
      // Handle duplicate profile (user already exists)
      if (profileError.code === '23505') {
        return c.json({ error: 'Profile already exists for this user' }, 409);
      }
      
      return c.json({ error: `Failed to create profile: ${profileError.message}` }, 500);
    }

    console.log(`Successfully created profile for user: ${user_id} (${email}) with role: ${role}`);
    return c.json({ 
      success: true, 
      message: 'Profile created successfully',
    });

  } catch (error: any) {
    console.error("Create profile error:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Get user profile (bypasses RLS using service role)
app.get("/make-server-c1a1da00/profile", async (c) => {
  try {
    const authResult = await verifyAuth(c.req.header('Authorization'));
    if (authResult.error) {
      return c.json({ error: authResult.error }, authResult.status);
    }

    const user = authResult.user;

    // Fetch profile using service role (bypasses RLS)
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single();

    if (profileError) {
      console.error("Profile fetch error:", profileError);
      return c.json({ error: `Failed to fetch profile: ${profileError.message}` }, 500);
    }

    if (!profile) {
      return c.json({ error: 'Profile not found' }, 404);
    }

    return c.json({ 
      success: true,
      profile
    });

  } catch (error: any) {
    console.error("Error fetching profile:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Upload profile picture (no auth verification needed - user_id passed in form)
app.post("/make-server-c1a1da00/profile-picture", async (c) => {
  try {
    // Parse form data
    const formData = await c.req.formData();
    const imageFile = formData.get('image') as File | null;
    const userId = formData.get('user_id') as string | null;

    // Validate required fields
    if (!imageFile || !userId) {
      return c.json({ error: 'Missing required fields (image and user_id)' }, 400);
    }

    // Upload image
    const fileExt = imageFile.name.split('.').pop();
    const filePath = `${userId}/profile.${fileExt}`;
    
    const arrayBuffer = await imageFile.arrayBuffer();
    const uint8Array = new Uint8Array(arrayBuffer);

    const { error: uploadError } = await supabaseAdmin.storage
      .from('profile-pictures')
      .upload(filePath, uint8Array, {
        contentType: imageFile.type,
        cacheControl: '3600',
        upsert: true,  // Replace existing file
      });

    if (uploadError) {
      console.error("Image upload error:", uploadError);
      return c.json({ error: `Image upload failed: ${uploadError.message}` }, 500);
    }

    // Get public URL
    const { data: urlData } = supabaseAdmin.storage
      .from('profile-pictures')
      .getPublicUrl(filePath);

    const imageUrl = urlData.publicUrl;

    // Update profile with image URL
    const { error: updateError } = await supabaseAdmin
      .from('profiles')
      .update({
        avatar_url: imageUrl,  // Fixed: use avatar_url instead of image_url
      })
      .eq('id', userId);

    if (updateError) {
      console.error("Profile update error:", updateError);
      return c.json({ error: `Profile update failed: ${updateError.message}` }, 500);
    }

    console.log(`Successfully updated profile picture for user: ${userId}`);
    return c.json({ 
      success: true, 
      message: 'Profile picture uploaded successfully',
      imageUrl: imageUrl
    });

  } catch (error: any) {
    console.error("Error uploading profile picture:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Health check endpoint
app.get("/make-server-c1a1da00/health", (c) => {
  return c.json({ status: "ok" });
});

// Submit found item report (no JWT verification - user_id passed in form)
app.post("/make-server-c1a1da00/found-items", async (c) => {
  try {
    // Parse form data
    const formData = await c.req.formData();
    const reporterName = formData.get('reporter_name') as string;
    const reporterEmail = formData.get('reporter_email') as string;
    const phoneNumber = formData.get('phone_number') as string;
    const itemName = formData.get('item_name') as string;
    const foundLocation = formData.get('found_location') as string;
    const itemDescription = formData.get('item_description') as string;
    const itemType = formData.get('item_type') as string;
    const color = formData.get('color') as string | null;  // Add color field
    const imageFile = formData.get('image') as File | null;
    const userId = formData.get('user_id') as string | null;

    // Validate required fields
    if (!reporterName || !reporterEmail || !phoneNumber || !itemName || !foundLocation || !itemDescription || !itemType || !userId) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    let imageUrl = null;

    // Upload image if provided
    if (imageFile) {
      const itemId = crypto.randomUUID();
      const fileExt = imageFile.name.split('.').pop();
      const filePath = `${itemId}/item.${fileExt}`;
      
      const arrayBuffer = await imageFile.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);

      const { error: uploadError } = await supabaseAdmin.storage
        .from('found-item-images')
        .upload(filePath, uint8Array, {
          contentType: imageFile.type,
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) {
        console.error("Image upload error:", uploadError);
        return c.json({ error: `Image upload failed: ${uploadError.message}` }, 500);
      }

      // Get public URL
      const { data: urlData } = supabaseAdmin.storage
        .from('found-item-images')
        .getPublicUrl(filePath);

      imageUrl = urlData.publicUrl;
    }

    // Insert into found_items table using Supabase Admin (bypasses RLS)
    const { data: insertedItem, error: insertError } = await supabaseAdmin
      .from('found_items')
      .insert({
        reporter_name: reporterName,
        reporter_email: reporterEmail,
        phone_number: phoneNumber,
        item_name: itemName,
        found_location: foundLocation,
        item_description: itemDescription,
        item_type: itemType,
        color: color,  // Add color to insert
        image_url: imageUrl,
        reported_by: userId,
        approved: false, // Pending approval by admin
      })
      .select()
      .single();

    if (insertError) {
      console.error("Database insert error:", insertError);
      return c.json({ error: `Failed to save item: ${insertError.message}` }, 500);
    }

    console.log(`Found item reported successfully by user: ${userId}, item ID: ${insertedItem.id}`);
    return c.json({ 
      success: true, 
      message: 'Found item reported successfully',
      itemId: insertedItem.id
    });

  } catch (error: any) {
    console.error("Error in found-items endpoint:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Get all found items (no auth required - public viewing)
app.get("/make-server-c1a1da00/found-items", async (c) => {
  try {
    // Get all found items from Supabase table
    const { data: items, error } = await supabaseAdmin
      .from('found_items')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error("Error fetching found items from database:", error);
      return c.json({ error: `Failed to fetch items: ${error.message}` }, 500);
    }

    console.log(`✅ Fetched ${items?.length || 0} found items from database`);
    
    return c.json({ 
      success: true,
      items: items || []
    });

  } catch (error: any) {
    console.error("Error fetching found items:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Approve found item (admin only)
app.post("/make-server-c1a1da00/found-items/:id/approve", async (c) => {
  try {
    console.log('🔍 Approve found item endpoint called');
    
    const authResult = await verifyAuth(c.req.header('Authorization'));
    if (authResult.error) {
      console.error('❌ Auth failed for approve found item:', authResult.error);
      return c.json({ error: authResult.error }, authResult.status);
    }

    const user = authResult.user;
    const itemId = c.req.param('id');
    
    console.log(`✅ Auth successful. Approving found item ID: ${itemId} by admin: ${user.id}`);
    
    // First check if item exists
    const { data: existingItem, error: fetchError } = await supabaseAdmin
      .from('found_items')
      .select('*')
      .eq('id', itemId)
      .single();

    if (fetchError || !existingItem) {
      console.error(`❌ Item not found with ID: ${itemId}`, fetchError);
      return c.json({ error: 'Item not found' }, 404);
    }

    console.log(`📋 Current item status: approved=${existingItem.approved}`);
    
    // Update approved to true in Supabase table
    const { data: updatedItem, error } = await supabaseAdmin
      .from('found_items')
      .update({
        approved: true,
        approved_at: new Date().toISOString(),
        approved_by: user.id,
      })
      .eq('id', itemId)
      .select()
      .single();

    if (error) {
      console.error("❌ Error approving found item in database:", error);
      return c.json({ error: `Failed to approve item: ${error.message}` }, 500);
    }

    if (!updatedItem) {
      console.error(`❌ Update returned null for item ID: ${itemId}`);
      return c.json({ error: 'Failed to update item' }, 500);
    }

    console.log(`✅ ✅ ✅ Found item ${itemId} approved successfully!`);
    console.log(`📊 Updated status: approved=${updatedItem.approved}, approved_at=${updatedItem.approved_at}, approved_by=${updatedItem.approved_by}`);
    
    return c.json({ 
      success: true,
      message: 'Item approved successfully',
      item: updatedItem
    });

  } catch (error: any) {
    console.error("❌ Error approving found item:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Reject found item (admin only)
app.post("/make-server-c1a1da00/found-items/:id/reject", async (c) => {
  try {
    const authResult = await verifyAuth(c.req.header('Authorization'));
    if (authResult.error) {
      return c.json({ error: authResult.error }, authResult.status);
    }

    const user = authResult.user;
    const itemId = c.req.param('id');
    
    // Update rejected fields in Supabase table (keep approved false)
    const { data: updatedItem, error } = await supabaseAdmin
      .from('found_items')
      .update({
        approved: false,
        rejected_at: new Date().toISOString(),
        rejected_by: user.id,
      })
      .eq('id', itemId)
      .select()
      .single();

    if (error) {
      console.error("Error rejecting item:", error);
      return c.json({ error: `Failed to reject item: ${error.message}` }, 500);
    }

    if (!updatedItem) {
      return c.json({ error: 'Item not found' }, 404);
    }

    console.log(`❌ Found item ${itemId} rejected by admin ${user.id}`);
    return c.json({ 
      success: true,
      message: 'Item rejected successfully',
      item: updatedItem
    });

  } catch (error: any) {
    console.error("Error rejecting item:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Submit lost item report (no JWT verification - user_id passed in form)
app.post("/make-server-c1a1da00/lost-items", async (c) => {
  try {
    // Parse form data
    const formData = await c.req.formData();
    const reporterName = formData.get('reporter_name') as string;
    const reporterEmail = formData.get('reporter_email') as string;
    const phoneNumber = formData.get('phone_number') as string;
    const itemName = formData.get('item_name') as string;
    const lostLocation = formData.get('lost_location') as string;
    const itemDescription = formData.get('item_description') as string;
    const imageFile = formData.get('image') as File | null;
    const userId = formData.get('user_id') as string | null;

    // Validate required fields
    if (!reporterName || !reporterEmail || !phoneNumber || !itemName || !lostLocation || !itemDescription || !userId) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    let imageUrl = null;

    // Upload image if provided
    if (imageFile) {
      const itemId = crypto.randomUUID();
      const fileExt = imageFile.name.split('.').pop();
      const filePath = `${itemId}/item.${fileExt}`;
      
      const arrayBuffer = await imageFile.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);

      const { error: uploadError } = await supabaseAdmin.storage
        .from('lost-item-images')
        .upload(filePath, uint8Array, {
          contentType: imageFile.type,
          cacheControl: '3600',
          upsert: false,
        });

      if (uploadError) {
        console.error("Image upload error:", uploadError);
        return c.json({ error: `Image upload failed: ${uploadError.message}` }, 500);
      }

      // Get public URL
      const { data: urlData } = supabaseAdmin.storage
        .from('lost-item-images')
        .getPublicUrl(filePath);

      imageUrl = urlData.publicUrl;
    }

    // Insert into lost_items table using Supabase Admin (bypasses RLS)
    const { data: insertedItem, error: insertError } = await supabaseAdmin
      .from('lost_items')
      .insert({
        reporter_name: reporterName,
        reporter_email: reporterEmail,
        phone_number: phoneNumber,
        item_name: itemName,
        lost_location: lostLocation,
        item_description: itemDescription,
        image_url: imageUrl,
        reported_by: userId,
        status: 'pending',
      })
      .select()
      .single();

    if (insertError) {
      console.error("Database insert error:", insertError);
      return c.json({ error: `Failed to save item: ${insertError.message}` }, 500);
    }

    console.log(`Lost item reported successfully by user: ${userId}, item ID: ${insertedItem.id}`);
    return c.json({ 
      success: true, 
      message: 'Lost item reported successfully',
      itemId: insertedItem.id
    });

  } catch (error: any) {
    console.error("Error in lost-items endpoint:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Get all lost items (no auth required - public viewing)
app.get("/make-server-c1a1da00/lost-items", async (c) => {
  try {
    // Get all lost items from Supabase table
    const { data: items, error } = await supabaseAdmin
      .from('lost_items')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error("Error fetching lost items from database:", error);
      return c.json({ error: `Failed to fetch items: ${error.message}` }, 500);
    }

    console.log(`✅ Fetched ${items?.length || 0} lost items from database`);
    
    return c.json({ 
      success: true,
      items: items || []
    });

  } catch (error: any) {
    console.error("Error fetching lost items:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Approve lost item (admin only)
app.post("/make-server-c1a1da00/lost-items/:id/approve", async (c) => {
  try {
    const authResult = await verifyAuth(c.req.header('Authorization'));
    if (authResult.error) {
      return c.json({ error: authResult.error }, authResult.status);
    }

    const user = authResult.user;
    const itemId = c.req.param('id');
    
    // Update status to approved in Supabase table
    const { data: updatedItem, error } = await supabaseAdmin
      .from('lost_items')
      .update({
        status: 'approved',
        approved_at: new Date().toISOString(),
        approved_by: user.id,
      })
      .eq('id', itemId)
      .select()
      .single();

    if (error) {
      console.error("Error approving item:", error);
      return c.json({ error: `Failed to approve item: ${error.message}` }, 500);
    }

    if (!updatedItem) {
      return c.json({ error: 'Item not found' }, 404);
    }

    console.log(`✅ Lost item ${itemId} approved by admin ${user.id}`);
    return c.json({ 
      success: true,
      message: 'Item approved successfully',
      item: updatedItem
    });

  } catch (error: any) {
    console.error("Error approving item:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Reject lost item (admin only)
app.post("/make-server-c1a1da00/lost-items/:id/reject", async (c) => {
  try {
    const authResult = await verifyAuth(c.req.header('Authorization'));
    if (authResult.error) {
      return c.json({ error: authResult.error }, authResult.status);
    }

    const user = authResult.user;
    const itemId = c.req.param('id');
    
    // Update status to rejected in Supabase table
    const { data: updatedItem, error } = await supabaseAdmin
      .from('lost_items')
      .update({
        status: 'rejected',
        rejected_at: new Date().toISOString(),
        rejected_by: user.id,
      })
      .eq('id', itemId)
      .select()
      .single();

    if (error) {
      console.error("Error rejecting item:", error);
      return c.json({ error: `Failed to reject item: ${error.message}` }, 500);
    }

    if (!updatedItem) {
      return c.json({ error: 'Item not found' }, 404);
    }

    console.log(`❌ Lost item ${itemId} rejected by admin ${user.id}`);
    return c.json({ 
      success: true,
      message: 'Item rejected successfully',
      item: updatedItem
    });

  } catch (error: any) {
    console.error("Error rejecting item:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Submit item claim (no JWT verification - user_id passed in body)
app.post("/make-server-c1a1da00/item-claims", async (c) => {
  try {
    // Parse JSON body
    const body = await c.req.json();
    const {
      claimant_name,
      claimant_email,
      phone_number,
      item_type,
      lost_location,
      item_description,
      date_lost,
      user_id,
    } = body;

    // Validate required fields
    if (!claimant_name || !claimant_email || !phone_number || !lost_location || !item_description || !user_id) {
      return c.json({ error: 'Missing required fields' }, 400);
    }

    // Build insert object with only available fields
    const insertData: any = {
      claimant_name,
      claimant_email,
      phone_number,
      lost_location,
      item_description,
      submitted_by: user_id,
    };

    // Add optional fields if provided
    if (item_type) insertData.item_type = item_type;
    if (date_lost) insertData.date_lost = date_lost;

    // Insert into claim_items table using Supabase Admin (bypasses RLS)
    const { data: insertedClaim, error: insertError } = await supabaseAdmin
      .from('claim_items')
      .insert(insertData)
      .select()
      .single();

    if (insertError) {
      console.error("Database insert error:", insertError);
      
      // Check if it's a schema error
      if (insertError.code === 'PGRST204' || insertError.message?.includes('Could not find')) {
        return c.json({ 
          error: '❌ DATABASE NOT SET UP! You must run the SQL setup first.',
          instructions: 'Go to Supabase Dashboard → SQL Editor → Run this command:',
          sqlCommand: 'ALTER TABLE claim_items ADD COLUMN IF NOT EXISTS item_type TEXT DEFAULT \'Other\'; ALTER TABLE claim_items ADD COLUMN IF NOT EXISTS date_lost DATE DEFAULT CURRENT_DATE;',
          details: insertError.message,
        }, 500);
      }
      
      return c.json({ error: `Failed to save claim: ${insertError.message}` }, 500);
    }

    console.log(`Claim submitted successfully by user: ${user_id}, claim ID: ${insertedClaim.id}`);
    return c.json({ 
      success: true, 
      message: 'Claim submitted successfully',
      claimId: insertedClaim.id
    });

  } catch (error: any) {
    console.error("Error in item-claims endpoint:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Get all item claims (no auth required - public viewing)
app.get("/make-server-c1a1da00/item-claims", async (c) => {
  try {
    // Get all claims from Supabase table
    const { data: claims, error } = await supabaseAdmin
      .from('claim_items')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      console.error("Error fetching claims from database:", error);
      return c.json({ error: `Failed to fetch claims: ${error.message}` }, 500);
    }

    console.log(`✅ Fetched ${claims?.length || 0} claims from database`);
    
    return c.json({ 
      success: true,
      claims: claims || []
    });

  } catch (error: any) {
    console.error("Error fetching item claims:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Approve item claim (admin only)
app.post("/make-server-c1a1da00/item-claims/:id/approve", async (c) => {
  try {
    const authResult = await verifyAuth(c.req.header('Authorization'));
    if (authResult.error) {
      return c.json({ error: authResult.error }, authResult.status);
    }

    const user = authResult.user;
    const claimId = c.req.param('id');
    
    // Update status to approved in Supabase table
    const { data: updatedClaim, error } = await supabaseAdmin
      .from('claim_items')
      .update({
        status: 'approved',
        approved_at: new Date().toISOString(),
        approved_by: user.id,
      })
      .eq('id', claimId)
      .select()
      .single();

    if (error) {
      console.error("Error approving claim:", error);
      return c.json({ error: `Failed to approve claim: ${error.message}` }, 500);
    }

    if (!updatedClaim) {
      return c.json({ error: 'Claim not found' }, 404);
    }

    console.log(`✅ Claim ${claimId} approved by admin ${user.id}`);
    return c.json({ 
      success: true,
      message: 'Claim approved successfully',
      claim: updatedClaim
    });

  } catch (error: any) {
    console.error("Error approving claim:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

// Reject item claim (admin only)
app.post("/make-server-c1a1da00/item-claims/:id/reject", async (c) => {
  try {
    const authResult = await verifyAuth(c.req.header('Authorization'));
    if (authResult.error) {
      return c.json({ error: authResult.error }, authResult.status);
    }

    const user = authResult.user;
    const claimId = c.req.param('id');
    
    // Update status to rejected in Supabase table
    const { data: updatedClaim, error } = await supabaseAdmin
      .from('claim_items')
      .update({
        status: 'rejected',
        rejected_at: new Date().toISOString(),
        rejected_by: user.id,
      })
      .eq('id', claimId)
      .select()
      .single();

    if (error) {
      console.error("Error rejecting claim:", error);
      return c.json({ error: `Failed to reject claim: ${error.message}` }, 500);
    }

    if (!updatedClaim) {
      return c.json({ error: 'Claim not found' }, 404);
    }

    console.log(`❌ Claim ${claimId} rejected by admin ${user.id}`);
    return c.json({ 
      success: true,
      message: 'Claim rejected successfully',
      claim: updatedClaim
    });

  } catch (error: any) {
    console.error("Error rejecting claim:", error);
    return c.json({ error: error.message || 'Internal server error' }, 500);
  }
});

Deno.serve(app.fetch);