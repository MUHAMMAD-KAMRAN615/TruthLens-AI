import { useState } from "react";
import { ShieldCheck, Loader2, ArrowLeft, KeyRound } from "lucide-react";
import { forgotPassword, login, resetPassword, signup } from "../api/client";

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 caret-indigo-600 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-[#2a3f63] dark:bg-[#0d182b] dark:text-slate-100 dark:placeholder:text-slate-400";

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState("login"); // "login" | "signup" | "forgot"
  const [resetStep, setResetStep] = useState(1); // 1 = request code, 2 = verify & set new password
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetCode, setResetCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [demoCode, setDemoCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setResetStep(1);
    setError("");
    setInfo("");
    setDemoCode("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setInfo("");
    try {
      if (mode === "signup") {
        const user = await signup({ username, email, password });
        onAuthenticated(user);
      } else if (mode === "login") {
        const user = await login({ email, password });
        onAuthenticated(user);
      } else if (mode === "forgot" && resetStep === 1) {
        const res = await forgotPassword({ email });
        setInfo(res.message);
        if (res.demo_reset_code) setDemoCode(res.demo_reset_code);
        setResetStep(2);
      } else if (mode === "forgot" && resetStep === 2) {
        const res = await resetPassword({
          email,
          token: resetCode,
          new_password: newPassword,
        });
        setPassword("");
        setResetCode("");
        setNewPassword("");
        setDemoCode("");
        setMode("login");
        setInfo(res.message);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#dce7f3] p-4 dark:bg-[#09111f]">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm dark:border-[#1e2d45] dark:bg-[#132038]">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              TruthLens AI
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Private Fake News &amp; Deepfake Verification
            </p>
          </div>
        </div>

        {mode !== "forgot" ? (
          <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-sm font-medium dark:bg-[#0d182b]">
            <button
              type="button"
              onClick={() => switchMode("login")}
              className={`rounded-lg py-2 transition ${
                mode === "login"
                  ? "bg-white text-indigo-700 shadow-xs dark:bg-[#1c2e4f] dark:text-indigo-300"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => switchMode("signup")}
              className={`rounded-lg py-2 transition ${
                mode === "signup"
                  ? "bg-white text-indigo-700 shadow-xs dark:bg-[#1c2e4f] dark:text-indigo-300"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Sign Up
            </button>
          </div>
        ) : (
          <div className="mb-5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-slate-100">
              <KeyRound className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Reset Password
            </div>
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to Log In
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        {info && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300">
            {info}
            {demoCode && (
              <p className="mt-1.5 font-mono text-sm font-bold">
                Demo Reset Code: {demoCode}
              </p>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Muhammad Kamran"
                className={INPUT_CLASS}
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className={INPUT_CLASS}
            />
          </div>

          {mode !== "forgot" && (
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Password
                </label>
                {mode === "login" && (
                  <button
                    type="button"
                    onClick={() => switchMode("forgot")}
                    className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    Forgot password?
                  </button>
                )}
              </div>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                className={INPUT_CLASS}
              />
            </div>
          )}

          {mode === "forgot" && resetStep === 2 && (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  6-Digit Reset Code
                </label>
                <input
                  type="text"
                  required
                  value={resetCode}
                  onChange={(e) => setResetCode(e.target.value)}
                  placeholder="Enter 6-digit code"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className={INPUT_CLASS}
                />
              </div>
            </>
          )}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            {mode === "signup"
              ? "Create Account"
              : mode === "login"
              ? "Sign In"
              : resetStep === 1
              ? "Send Reset Code"
              : "Update Password"}
          </button>
        </form>
      </div>
    </div>
  );
}