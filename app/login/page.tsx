"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, Lock, Mail, Zap } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  function handleLogin(e: React.FormEvent) {
    e.preventDefault();

    if (!email || !password) return;

    sessionStorage.setItem("factoryos-demo-session", "true");
    sessionStorage.setItem("factoryos-user", email);

    router.push("/modules");
  }

  return (
    <main className="login-stage">
      <div className="login-grid" />

      <div className="login-orb orb-one" />
      <div className="login-orb orb-two" />
      <div className="login-orb orb-three" />
      <div className="login-orb orb-four" />
      <div className="login-orb orb-five" />

      <motion.section
        initial={{ opacity: 0, y: 35, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.8, ease: "easeOut" }}
        className="login-card"
      >
        <div className="login-brand">
          <div className="login-logo">
            <Zap size={25} fill="currentColor" />
          </div>

          <div>
            <h1>
              Factory<span>OS</span>
            </h1>
            <p>FACTORY MANAGEMENT PLATFORM</p>
          </div>
        </div>

        <div className="login-heading">
          <h2>
            Welcome <span>Back.</span>
          </h2>
        </div>

        <form onSubmit={handleLogin} className="login-form">
          <div className="login-field">
            <label>Email Address</label>

            <div className="login-input-wrap">
              <Mail size={18} />

              <input
                type="email"
                required
                placeholder="admin@factory.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          <div className="login-field">
            <label>Password</label>

            <div className="login-input-wrap">
              <Lock size={18} />

              <input
                type={showPassword ? "text" : "password"}
                required
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />

              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="login-options">
            <label className="remember-option">
              <input type="checkbox" />
              <span>Remember me</span>
            </label>

            <button type="button" className="forgot-link">
              Forgot password?
            </button>
          </div>

          <motion.button
            type="submit"
            whileHover={{ scale: 1.025 }}
            whileTap={{ scale: 0.98 }}
            className="login-submit"
          >
            <span>Sign In</span>
            <ArrowRight size={19} />
          </motion.button>
        </form>

        <div className="login-footer">
          <span className="footer-line" />
          <span>FACTORYOS INTELLIGENCE</span>
          <span className="footer-line" />
        </div>

        <p className="login-copyright">© 2026 FactoryOS. All rights reserved.</p>
      </motion.section>
    </main>
  );
}
