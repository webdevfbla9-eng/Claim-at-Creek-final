import { useState } from "react";
import { motion } from "motion/react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { supabase } from "../utils/supabase";
import { publicAnonKey } from "/utils/supabase/info";
import leftSideImg from "../../imports/1-1.png";
import rightSideImg from "../../imports/2-1.png";
import logoImg from "../../imports/ChatGPT_Image_Jun_27__2026_at_06_14_00_PM-removebg-preview-1.png";

export default function LoginPage() {
  const navigate = useNavigate();
  const [animationComplete, setAnimationComplete] = useState(false);
  const [isStudent, setIsStudent] = useState(true);
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [selectedRole, setSelectedRole] = useState('student');

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Step 1: Sign up user with Supabase Auth, storing role in metadata
      const { data: { user }, error: signupError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            full_name: fullName,
            role: selectedRole, // Store role in user metadata
          }
        }
      });

      if (signupError) {
        console.error('Signup failed:', signupError);
        
        // Handle existing user
        if (signupError.message.includes('already registered')) {
          toast.error('This email is already registered. Please sign in instead.');
          setIsSignup(false);
          setPassword('');
          setFullName('');
        } else {
          toast.error(signupError.message || 'Failed to create account');
        }
        
        setLoading(false);
        return;
      }

      if (!user) {
        toast.error('Failed to create account');
        setLoading(false);
        return;
      }

      // Step 2: Create profile via server (bypasses RLS using service role)
      const response = await fetch(
        'https://jcqhieiipxvkiejudnzb.supabase.co/functions/v1/make-server-c1a1da00/create-profile',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${publicAnonKey}`,
          },
          body: JSON.stringify({
            user_id: user.id,
            email: email,
            full_name: fullName,
            role: selectedRole,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok) {
        console.error('Profile creation error:', result);
        toast.error(result.error || 'Failed to create profile');
        setLoading(false);
        return;
      }

      toast.success('Account created successfully! Logging you in...');
      
      // Step 3: Sign in the user immediately
      const { data: loginData, error: loginError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (loginError || !loginData.user) {
        toast.error('Account created but login failed. Please sign in manually.');
        setIsSignup(false);
        setPassword('');
        setFullName('');
        setLoading(false);
        return;
      }

      // Navigate based on role from user metadata
      const userRole = loginData.user.user_metadata?.role || 'student';
      if (userRole === 'admin') {
        navigate('/admin-dashboard');
      } else {
        navigate('/dashboard');
      }

    } catch (error: any) {
      console.error('Signup error:', error);
      toast.error(error.message || 'Failed to create account');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Sign in with Supabase
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast.error(error.message);
        setLoading(false);
        return;
      }

      if (!data.user || !data.session) {
        toast.error('Failed to sign in');
        setLoading(false);
        return;
      }

      toast.success('Welcome back!');

      // Navigate based on role from user metadata (stored during signup)
      const userRole = data.user.user_metadata?.role || 'student';
      if (userRole === 'admin') {
        navigate('/admin-dashboard');
      } else {
        navigate('/dashboard');
      }
    } catch (error: any) {
      console.error('Login error:', error);
      toast.error(error.message || 'Failed to sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-visible" style={{ backgroundColor: "#54a5d5" }}>
      {/* Animated Images */}
      {/* Left side image - comes from right, zooms to very left */}
      <motion.div
        initial={{ x: "100vw", scale: 0.3 }}
        animate={{ x: 0, scale: 1 }}
        transition={{ duration: 1.5, ease: "easeInOut" }}
        className="fixed left-0 top-0 bottom-0 w-[320px] z-10 pointer-events-none flex items-center"
      >
        <img
          src={leftSideImg}
          alt="Left decoration"
          className="w-full h-full object-contain object-center"
        />
      </motion.div>

      {/* Right side image - comes from left, zooms to very right */}
      <motion.div
        initial={{ x: "-100vw", scale: 0.3 }}
        animate={{ x: 0, scale: 1 }}
        transition={{ duration: 1.5, delay: 0.3, ease: "easeInOut" }}
        onAnimationComplete={() => setAnimationComplete(true)}
        className="fixed right-0 top-0 bottom-0 w-[320px] z-10 pointer-events-none flex items-center"
      >
        <img
          src={rightSideImg}
          alt="Right decoration"
          className="w-full h-full object-contain object-center"
        />
      </motion.div>

      {/* Login/Signup Form */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: animationComplete ? 1 : 0 }}
        transition={{ duration: 0.8 }}
        className="w-full max-w-md px-8 z-20 relative"
      >
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-800 mb-2">Claim at Creek</h1>
            <p className="text-gray-600">Lost & Found Management System</p>
            <img src={logoImg} alt="Claim at Creek logo" className="mx-auto mt-4 h-20 w-auto object-contain" />
          </div>

          {/* Toggle between Student and Admin */}
          <div className="flex rounded-lg overflow-hidden mb-6" style={{ backgroundColor: "#e8f4fa" }}>
            <button
              type="button"
              onClick={() => {
                setIsStudent(true);
                setSelectedRole('student');
              }}
              className={`flex-1 py-3 font-medium transition-all hover:bg-[#FF746C] hover:text-white ${
                isStudent ? "bg-[#54a5d5] text-white" : "bg-transparent text-gray-700"
              }`}
            >
              User {isSignup ? "Signup" : "Login"}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsStudent(false);
                setSelectedRole('admin');
              }}
              className={`flex-1 py-3 font-medium transition-all hover:bg-[#FF746C] hover:text-white ${
                !isStudent ? "bg-[#54a5d5] text-white" : "bg-transparent text-gray-700"
              }`}
            >
              Admin {isSignup ? "Signup" : "Login"}
            </button>
          </div>

          <form onSubmit={isSignup ? handleSignup : handleLogin} className="space-y-6">
            {isSignup && (
              <div>
                <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-2">
                  Full Name
                </label>
                <input
                  type="text"
                  id="fullName"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5] focus:border-transparent"
                  placeholder="Enter your full name"
                />
              </div>
            )}

            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">
                Email Address
              </label>
              <input
                type="email"
                id="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5] focus:border-transparent"
                placeholder="Enter your email"
              />
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-2">
                Password
              </label>
              <input
                type="password"
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#54a5d5] focus:border-transparent"
                placeholder="Enter your password"
              />
            </div>

            {!isSignup && (
              <div className="text-right">
                <button
                  type="button"
                  onClick={() => navigate("/forgot-password")}
                  className="text-sm hover:underline"
                  style={{ color: "#54a5d5" }}
                >
                  Forgot Password?
                </button>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 bg-[#54a5d5] text-white font-medium rounded-lg transition-all hover:bg-[#FF746C] disabled:opacity-50"
            >
              {loading ? "Please wait..." : isSignup ? "Create Account" : "Sign In"}
            </button>
          </form>

          <div className="mt-6 text-center">
            <button
              type="button"
              onClick={() => {
                setIsSignup(!isSignup);
                setPassword("");
                setFullName("");
              }}
              className="text-sm hover:underline"
              style={{ color: "#54a5d5" }}
            >
              {isSignup ? "Already have an account? Sign in" : "Don't have an account? Sign up"}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}