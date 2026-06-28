import { useState } from "react";
import { useNavigate } from "react-router";
import { motion } from "motion/react";
import { ArrowLeft, CheckCircle } from "lucide-react";

export default function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Mock sending reset email
    setShowSuccess(true);
  };

  return (
    <div className="min-h-screen flex items-center justify-center" style={{ backgroundColor: "#54a5d5" }}>
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md px-8"
      >
        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <button
            onClick={() => navigate("/")}
            className="flex items-center gap-2 text-gray-600 hover:text-gray-800 mb-6 transition-colors"
          >
            <ArrowLeft size={20} />
            <span>Back to Login</span>
          </button>

          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-800 mb-2">Forgot Password</h1>
            <p className="text-gray-600">
              Enter your email and we'll send you a reset link
            </p>
          </div>

          {!showSuccess ? (
            <form onSubmit={handleSubmit} className="space-y-6">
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

              <button
                type="submit"
                className="w-full py-3 bg-[#54a5d5] text-white font-medium rounded-lg transition-all hover:bg-[#FF746C]"
              >
                Send Reset Link
              </button>
            </form>
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              className="text-center py-8"
            >
              <CheckCircle size={64} className="mx-auto mb-4" style={{ color: "#54a5d5" }} />
              <h2 className="text-2xl font-bold text-gray-800 mb-2">Email Sent!</h2>
              <p className="text-gray-600 mb-6">
                A password reset link has been sent to <strong>{email}</strong>
              </p>
              <button
                onClick={() => navigate("/")}
                className="px-6 py-3 bg-[#54a5d5] text-white font-medium rounded-lg transition-all hover:bg-[#FF746C]"
              >
                Return to Login
              </button>
            </motion.div>
          )}
        </div>
      </motion.div>
    </div>
  );
}
