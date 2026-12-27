import { useCallback, useEffect, useState } from "react";
import {
  Users,
  Sliders,
  Flag,
  Database,
  FileSpreadsheet,
  Activity,
  Trash2,
  Loader2,
  CheckCircle2,
  Search,
} from "lucide-react";
import {
  deleteAdminUser,
  downloadAdminBackup,
  downloadAdminCsv,
  getAdminAnalytics,
  getAdminConfig,
  getAdminLogs,
  getAdminReports,
  getAdminUsers,
  updateAdminConfig,
  updateAdminReportStatus,
  updateAdminUserRole,
  updateAdminUserStatus,
} from "../api/client";

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-600 dark:border-[#2a3f63] dark:bg-[#0d182b] dark:text-slate-100";

export default function AdminView({ currentUserId }) {
  const [section, setSection] = useState("overview");
  const [analytics, setAnalytics] = useState(null);
  const [users, setUsers] = useState([]);
  const [search, setSearch] = useState("");
  const [reports, setReports] = useState([]);
  const [logs, setLogs] = useState([]);
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const flash = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(""), 3000);
  };

  const loadAll = useCallback(async (q = "") => {
    setLoading(true);
    setError("");
    try {
      const [a, u, r, c, l] = await Promise.all([
        getAdminAnalytics(14),
        getAdminUsers(q),
        getAdminReports(),
        getAdminConfig(),
        getAdminLogs(80),
      ]);
      setAnalytics(a);
      setUsers(u.items || []);
      setReports(r.items || []);
      setConfig(c);
      setLogs(l.items || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleSaveConfig = async (e) => {
    e.preventDefault();
    setError("");
    try {
      const updated = await updateAdminConfig({
        num_frames: Number(config.num_frames),
        face_ensemble_threshold: Number(config.face_ensemble_threshold),
        face_peak_threshold: Number(config.face_peak_threshold),
        scene_ensemble_threshold: Number(config.scene_ensemble_threshold),
        scene_peak_threshold: Number(config.scene_peak_threshold),
        blur_threshold: Number(config.blur_threshold),
      });
      setConfig(updated);
      flash("Model thresholds saved and active immediately.");
    } catch (err) {
      setError(err.message);
    }
  };

  const tabs = [
    { id: "overview", label: "System & Backup", icon: Database },
    { id: "users", label: `Users (${users.length})`, icon: Users },
    { id: "reports", label: `Reports (${reports.filter((r) => r.status === "pending").length})`, icon: Flag },
    { id: "config", label: "Model Config", icon: Sliders },
    { id: "logs", label: "Audit Logs", icon: Activity },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {tabs.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                section === id
                  ? "bg-blue-600 text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#1e2d45] dark:bg-[#132038] dark:text-slate-200"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => downloadAdminCsv().catch((e) => setError(e.message))}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#223352] dark:bg-[#132038] dark:text-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => downloadAdminBackup().catch((e) => setError(e.message))}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-indigo-600 dark:hover:bg-indigo-700"
          >
            <Database className="h-3.5 w-3.5" /> Backup DB
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-950/40 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" /> {notice}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : (
        <>
          {section === "overview" && analytics && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Total Users", value: analytics.total_users, sub: `${analytics.active_users} active · ${analytics.suspended_users} suspended` },
                { label: "All-User Checks", value: analytics.total_checks, sub: `${analytics.by_modality?.text || 0} text · ${analytics.by_modality?.video || 0} video` },
                { label: "Avg Inference Speed", value: `${analytics.avg_text_inference_ms} ms`, sub: `Video avg: ${(analytics.avg_video_inference_ms / 1000).toFixed(1)} s` },
                { label: "Feedback & Reports", value: `${analytics.avg_feedback_rating || "—"} ★`, sub: `${analytics.total_feedback} ratings · ${analytics.pending_reports} pending reports` },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1e2d45] dark:bg-[#132038]"
                >
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                  <p className="mt-2 text-2xl font-extrabold text-slate-900 dark:text-slate-100">{card.value}</p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{card.sub}</p>
                </div>
              ))}
            </div>
          )}

          {section === "users" && (
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1e2d45] dark:bg-[#132038]">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadAll(search);
                }}
                className="flex gap-2"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search users by name or email..."
                    className={`${INPUT_CLASS} pl-9`}
                  />
                </div>
                <button type="submit" className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white">
                  Search
                </button>
              </form>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-slate-500 dark:border-[#1e2d45]">
                    <tr>
                      <th className="py-2 pr-3">User</th>
                      <th className="py-2 pr-3">Role</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Checks</th>
                      <th className="py-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-[#1e2d45]">
                    {users.map((u) => {
                      const isSelf = u.id === currentUserId;
                      return (
                        <tr key={u.id}>
                          <td className="py-3 pr-3">
                            <p className="font-semibold text-slate-900 dark:text-slate-100">{u.username}</p>
                            <p className="text-slate-500 dark:text-slate-400">{u.email}</p>
                          </td>
                          <td className="py-3 pr-3 capitalize">{u.role}</td>
                          <td className="py-3 pr-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 font-semibold ${
                                u.status === "active"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                                  : "bg-rose-50 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300"
                              }`}
                            >
                              {u.status}
                            </span>
                          </td>
                          <td className="py-3 pr-3 font-semibold">{u.total_submissions}</td>
                          <td className="py-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={async () => {
                                  const next = u.status === "active" ? "suspended" : "active";
                                  await updateAdminUserStatus(u.id, next);
                                  flash(`User ${next}.`);
                                  loadAll(search);
                                }}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-[#223352]"
                              >
                                {u.status === "active" ? "Suspend" : "Activate"}
                              </button>
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={async () => {
                                  const nextRole = u.role === "admin" ? "user" : "admin";
                                  await updateAdminUserRole(u.id, nextRole);
                                  flash(`Role changed to ${nextRole}.`);
                                  loadAll(search);
                                }}
                                className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold hover:bg-slate-50 disabled:opacity-40 dark:border-[#223352]"
                              >
                                Make {u.role === "admin" ? "User" : "Admin"}
                              </button>
                              <button
                                type="button"
                                disabled={isSelf}
                                onClick={async () => {
                                  if (!window.confirm(`Delete ${u.email} and all their history?`)) return;
                                  await deleteAdminUser(u.id);
                                  flash("User deleted.");
                                  loadAll(search);
                                }}
                                className="rounded-lg border border-rose-200 p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-500/30"
                                title="Delete user"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {section === "reports" && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1e2d45] dark:bg-[#132038]">
              {reports.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No user reports yet.</p>
              ) : (
                reports.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 p-4 text-xs dark:border-[#1e2d45]"
                  >
                    <div className="space-y-1">
                      <p className="font-bold text-slate-900 dark:text-slate-100">
                        #{r.id} · {r.report_type.replace("_", " ").toUpperCase()} ({r.status})
                      </p>
                      <p className="text-slate-500 dark:text-slate-400">
                        By {r.user_email} · Verdict: <strong>{r.verdict}</strong> · Preview: {r.input_preview}
                      </p>
                      {r.description && <p className="text-slate-700 dark:text-slate-200">&ldquo;{r.description}&rdquo;</p>}
                    </div>
                    <div className="flex gap-1.5">
                      {["reviewed", "resolved", "rejected"].map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={async () => {
                            await updateAdminReportStatus(r.id, st);
                            flash(`Report #${r.id} marked ${st}.`);
                            loadAll(search);
                          }}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 font-semibold capitalize hover:bg-slate-50 dark:border-[#223352]"
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {section === "config" && config && (
            <form
              onSubmit={handleSaveConfig}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-[#1e2d45] dark:bg-[#132038]"
            >
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Live Video Detection Thresholds (video_thresholds.json)
              </h3>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {[
                  ["num_frames", "Sampled Frames (5–30)", 1],
                  ["face_ensemble_threshold", "Face Ensemble Threshold", 0.01],
                  ["face_peak_threshold", "Face Peak Threshold", 0.01],
                  ["scene_ensemble_threshold", "Scene (CLIP) Threshold", 0.01],
                  ["scene_peak_threshold", "Scene Peak Threshold", 0.01],
                  ["blur_threshold", "Laplacian Blur Cutoff", 1],
                ].map(([key, label, step]) => (
                  <div key={key}>
                    <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-300">
                      {label}
                    </label>
                    <input
                      type="number"
                      step={step}
                      value={config[key]}
                      onChange={(e) => setConfig({ ...config, [key]: e.target.value })}
                      className={INPUT_CLASS}
                    />
                  </div>
                ))}
              </div>
              <button
                type="submit"
                className="rounded-xl bg-blue-600 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Save Live Configuration
              </button>
            </form>
          )}

          {section === "logs" && (
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white p-5 dark:border-[#1e2d45] dark:bg-[#132038]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-slate-500 dark:border-[#1e2d45]">
                  <tr>
                    <th className="py-2 pr-3">Time (UTC)</th>
                    <th className="py-2 pr-3">User</th>
                    <th className="py-2 pr-3">Action</th>
                    <th className="py-2 pr-3">Severity</th>
                    <th className="py-2">IP</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-[#1e2d45]">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-500">{l.created_at.slice(0, 19).replace("T", " ")}</td>
                      <td className="py-2.5 pr-3">{l.user_email || "system"}</td>
                      <td className="py-2.5 pr-3 font-semibold">{l.action}</td>
                      <td className="py-2.5 pr-3 uppercase">{l.severity}</td>
                      <td className="py-2.5 text-slate-500">{l.ip_address}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}