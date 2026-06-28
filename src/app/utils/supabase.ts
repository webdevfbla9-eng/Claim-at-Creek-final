import { createClient } from "@supabase/supabase-js";
import { projectId, publicAnonKey } from "/utils/supabase/info";

// Create Supabase client for auth operations
export const supabase = createClient(
  `https://${projectId}.supabase.co`,
  publicAnonKey
);

// API base URL for backend server
export const API_BASE_URL = `https://${projectId}.supabase.co/functions/v1/make-server-c1a1da00`;

// Helper to get auth headers
export const getAuthHeaders = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  
  return {
    "Content-Type": "application/json",
    "Authorization": session?.access_token ? `Bearer ${session.access_token}` : `Bearer ${publicAnonKey}`,
  };
};

// Helper to get auth headers for form data
export const getAuthHeadersForFormData = async () => {
  const { data: { session } } = await supabase.auth.getSession();
  
  return {
    "Authorization": session?.access_token ? `Bearer ${session.access_token}` : `Bearer ${publicAnonKey}`,
  };
};
