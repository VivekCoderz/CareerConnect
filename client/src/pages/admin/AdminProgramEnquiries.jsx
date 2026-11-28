import { useState, useEffect, useCallback, useRef } from "react";
import { ChevronLeft, ChevronRight, Download, Inbox, Search, X } from "lucide-react";
import AdminLayout from "../../components/admin/AdminLayout";
import {
  getProgramOptions,
  getProgramEnquiries,
  updateProgramEnquiry,
  exportProgramEnquiriesCsv,
  saveCsv,
} from "../../services/adminProgramEnquiryService";

// C15: enquiries about the career programmes (C10), for the super admin. The team calls each
// student back and records the outcome here; notes are internal and never shown to the student.

const ENQUIRY_STATUSES =["New", "Contacted", "Enrolled", "Not interested"];
const PAGE_SIZE = 25;
const NOTE_MAX = 1000;

const STATUS_STYLES = {
  New: "bg-amber-50 text-amber-700 ring-amber-200",
  Contacted: "bg-sky-50 text-sky-700 ring-sky-200",
  Enrolled: "bg-emerald-50 text-emerald-700 ring-emerald-200",
  "Not interested": "bg-slate-100 text-slate-600 ring-slate-200",
};
const YEAR_LABELS = { 1: "1st year", 2: "2nd year", 3: "3rd year", 4: "4th year", 5: "5th year", graduated: "Graduated" };
const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");

const inputClass =
  "w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition";

const formatIst =(value) =>
  value
    ? new Date(value).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

const StatusBadge = ({ status }) => (
  <span
    className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ring-1 ring-inset whitespace-nowrap ${
      STATUS_STYLES[status] || STATUS_STYLES["Not interested"]
    }`}
  >
    {status}
  </span>
);

const Field = ({ label, children }) => (
  <div className="min-w-0">
    <dt className="text-xs text-slate-500">{label}</dt>
    <dd className="text-sm font-medium text-slate-900 wrap-break-word">{children || "—"}</dd>
  </div>
);

// Side panel with every field, the status history and the status form.
const EnquiryDrawer = ({ enquiry, onClose, onSaved }) => {
  const [status, setStatus] = useState(enquiry.status);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const closeRef = useRef(null);

  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (status === enquiry.status && !note.trim()) {
      setError("Change the status or add a note.");
      return;
    }
    setSaving(true);
    try {
      const res = await updateProgramEnquiry(enquiry._id, { status, note: note.trim() });
      setNote("");
      onSaved(res.data.enquiry);
    } catch (err) {
      setError(err.response?.data?.message || "Could not save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const history = [...(enquiry.history || [])].reverse();

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="enquiry-title">
      <button type="button" aria-label="Close" className="absolute inset-0 bg-slate-900/30" onClick={onClose} tabIndex={-1} />
      <div className="relative w-full max-w-lg h-full bg-white shadow-xl overflow-y-auto">
        <div className="sticky top-0 bg-white border-b border-slate-200 px-5 py-4 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id="enquiry-title" className="text-base font-semibold text-slate-900 wrap-break-word">{enquiry.name}</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              {enquiry.reference}
              <span className="mx-1.5 text-slate-300">•</span>
              {formatIst(enquiry.createdAt)}
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label="Close enquiry"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-5 space-y-6">
          <div className="flex items-center gap-2 flex-wrap">
            <StatusBadge status={enquiry.status} />
            <span className="text-sm text-slate-700">{enquiry.programTitle}</span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <Field label="Email">{enquiry.email}</Field>
            <Field label="Mobile">{enquiry.phone ? `${enquiry.countryCode} ${enquiry.phone}` : ""}</Field>
            <Field label="College">{enquiry.college}</Field>
            <Field label="Degree">{enquiry.degree}</Field>
            <Field label="Year of study">{YEAR_LABELS[enquiry.yearOfStudy] || enquiry.yearOfStudy}</Field>
            <Field label="City">{enquiry.city}</Field>
            <Field label="Preferred level">{capitalise(enquiry.level)}</Field>
            <Field label="Logged in when sent">{enquiry.user ? "Yes" : "No"}</Field>
          </dl>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Message from the student</h3>
            <p className="text-sm text-slate-700 mt-1 whitespace-pre-wrap wrap-break-word">
              {enquiry.message || <span className="text-slate-400">No message.</span>}
            </p>
          </div>

          <form onSubmit={submit} className="pt-5 border-t border-slate-200 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Update after the call</h3>
            <div className="space-y-1.5 max-w-xs">
              <label htmlFor="enquiry-status" className="text-sm font-medium text-slate-700">Status</label>
              <select id="enquiry-status" value={status} onChange={(e) => setStatus(e.target.value)} className={inputClass}>
                {ENQUIRY_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="enquiry-note" className="text-sm font-medium text-slate-700">Note (only admins see it)</label>
              <textarea
                id="enquiry-note"
                rows={3}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="What was discussed, or when to call back"
                className={`${inputClass} resize-y`}
              />
            </div>
            {error && <p role="alert" className="text-sm text-rose-600">{error}</p>}
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-60 transition"
            >
              {saving ? "Saving..." : "Save"}
            </button>
          </form>

          <div className="pt-5 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">History</h3>
            {history.length === 0 ? (
              <p className="text-sm text-slate-500 mt-1">No changes yet.</p>
            ) : (
              <ol className="mt-2 space-y-3">
                {history.map((h, i) => (
                  <li key={`${h.at}-${i}`} className="text-sm">
                    <p className="text-slate-900">
                      {h.from === h.to ? `Note on ${h.to}` : `${h.from} → ${h.to}`}
                      <span className="text-slate-500"> · {h.byName || "Admin"} · {formatIst(h.at)}</span>
                    </p>
                    {h.note && <p className="text-slate-600 mt-0.5 whitespace-pre-wrap wrap-break-word">{h.note}</p>}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const AdminProgramEnquiries = () => {
  const [enquiries, setEnquiries] = useState([]);
  const [statusCounts, setStatusCounts] = useState({});
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 });
  const [programs, setPrograms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const [status, setStatus] = useState("all");
  const [program, setProgram] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  // Kept apart from the list so the drawer stays open when a save moves it out of the filter.
  const [openEnquiry, setOpenEnquiry] = useState(null);
  const closeDrawer = useCallback(() => setOpenEnquiry(null), []);

  // Any filter change starts again from page 1 (set together, so only one request goes out).
  const filterSetter = (setter) => (value) => {
    setter(value);
    setPage(1);
    setLoading(true);
  };

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      const next = searchInput.trim();
      setSearch((prev) => {
        if (prev !== next) setPage(1);
        return next;
      });
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    getProgramOptions()
      .then((res) => setPrograms(res?.programs || []))
      .catch(() => setPrograms([]));
  }, []);

  const filters = useCallback(
    () => ({
      ...(status !== "all" && { status }),
      ...(program && { program }),
      ...(from && { from }),
      ...(to && { to }),
      ...(search && { search }),
    }),
    [status, program, from, to, search]
  );

  // Only the latest request may update the list, so a slow old response can't overwrite it.
  // State is set only when the request settles (this runs inside an effect).
  const requestId = useRef(0);
  const fetchList = useCallback(() => {
    const id = ++requestId.current;
    return getProgramEnquiries({ ...filters(), page, limit: PAGE_SIZE })
      .then((res) => {
        if (id !== requestId.current) return;
        const data = res?.data || {};
        setLoadError("");
        setEnquiries(data.enquiries || []);
        setStatusCounts(data.statusCounts || {});
        setPagination(data.pagination || { page: 1, pages: 1, total: 0 });
      })
      .catch((err) => {
        if (id !== requestId.current) return;
        setEnquiries([]);
        setLoadError(err.response?.data?.message || "Could not load enquiries. Refresh to try again.");
      })
      .finally(() => {
        if (id === requestId.current) setLoading(false);
      });
  }, [filters, page]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  // Refresh button and after a save: show the spinner, then fetch again.
  const load = () => {
    setLoading(true);
    fetchList();
  };

  const handleExport = async () => {
    setExporting(true);
    setExportError("");
    try {
      const blob = await exportProgramEnquiriesCsv(filters());
      const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
      saveCsv(blob, `programme-enquiries-${day}.csv`);
    } catch {
      setExportError("Could not export. Try again.");
    } finally {
      setExporting(false);
    }
  };

  const handleSaved = (updated) => {
    setOpenEnquiry(updated);
    setEnquiries((prev) => prev.map((e) => (e._id === updated._id ? updated : e)));
    // Counts and the status filter may have changed; reload in the background.
    load();
  };

  const total = Object.values(statusCounts).reduce((a, b) => a + b, 0);
  const tabs = [{ value: "all", label: "All", count: total }, ...ENQUIRY_STATUSES.map((s) => ({ value: s, label: s, count: statusCounts[s] || 0 }))];
  const filtering = status !== "all" || program || from || to || search;

  return (
    <AdminLayout onRefresh={load} isRefreshing={loading}>
      <div className="max-w-6xl mx-auto">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-5 sm:px-6 pt-5 border-b border-slate-200">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Programme Enquiries</h2>
                <p className="text-sm text-slate-500 mt-0.5">Students asking about the career programmes. Call them back and record the outcome.</p>
              </div>
              <div className="flex flex-col items-start sm:items-end gap-1">
                <button
                  type="button"
                  onClick={handleExport}
                  disabled={exporting}
                  className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  {exporting ? "Exporting..." : "Export CSV"}
                </button>
                {exportError && <p className="text-xs text-rose-600">{exportError}</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="enquiry-search"
                  type="search"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Name, email, mobile, college"
                  aria-label="Search enquiries"
                  className={`${inputClass} pl-9`}
                />
              </div>
              <select id="enquiry-program" aria-label="Programme" value={program} onChange={(e) => filterSetter(setProgram)(e.target.value)} className={inputClass}>
                <option value="">All programmes</option>
                {programs.map((p) => (
                  <option key={p.slug} value={p.slug}>{p.title}</option>
                ))}
              </select>
              <label className="flex items-center gap-2 text-sm text-slate-500">
                From
                <input id="enquiry-from" type="date" value={from} max={to || undefined} onChange={(e) => filterSetter(setFrom)(e.target.value)} className={inputClass} />
              </label>
              <label className="flex items-center gap-2 text-sm text-slate-500">
                To
                <input id="enquiry-to" type="date" value={to} min={from || undefined} onChange={(e) => filterSetter(setTo)(e.target.value)} className={inputClass} />
              </label>
            </div>

            <div className="flex items-center gap-6 overflow-x-auto scrollbar-none mt-4" role="tablist" aria-label="Status">
              {tabs.map(({ value, label, count }) => {
                const active = status === value;
                return (
                  <button
                    key={value}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => filterSetter(setStatus)(value)}
                    className={`inline-flex items-center gap-2 pb-3 -mb-px border-b-2 text-sm font-medium whitespace-nowrap transition ${
                      active ? "border-indigo-600 text-indigo-600" : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {label}
                    <span className={`px-1.5 rounded-full text-xs ${active ? "bg-indigo-50" : "bg-slate-100"}`}>{count}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {loadError ? (
            <p role="alert" className="px-6 py-10 text-center text-sm text-rose-600">{loadError}</p>
          ) : loading && enquiries.length === 0 ? (
            <div className="py-16 flex justify-center">
              <div className="w-6 h-6 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : enquiries.length === 0 ? (
            <div className="py-16 px-6 flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mb-4">
                <Inbox className="w-6 h-6 text-slate-400" />
              </div>
              <p className="text-base font-medium text-slate-800">{filtering ? "No matching enquiries" : "No enquiries yet"}</p>
              <p className="text-sm text-slate-500 mt-1">
                {filtering ? "Try a different filter or search term." : "Enquiries from the programme pages will appear here."}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {enquiries.map((e) => {
                const isNew = e.status === "New";
                return (
                  <li key={e._id}>
                    <button
                      type="button"
                      onClick={() => setOpenEnquiry(e)}
                      className={`w-full text-left px-5 sm:px-6 py-3.5 flex items-center gap-4 group transition ${
                        isNew ? "bg-amber-50/60 hover:bg-amber-50" : "hover:bg-slate-50"
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`w-2 h-2 rounded-full shrink-0 ${isNew ? "bg-amber-500" : "bg-transparent"}`}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`text-sm truncate ${isNew ? "font-semibold text-slate-900" : "font-medium text-slate-800"}`}>{e.name}</span>
                          <StatusBadge status={e.status} />
                        </div>
                        <p className="text-sm text-slate-500 mt-0.5 truncate">
                          {e.programTitle}
                          <span className="mx-1.5 text-slate-300">•</span>
                          {capitalise(e.level)}
                          <span className="mx-1.5 text-slate-300">•</span>
                          {e.college}
                        </p>
                      </div>
                      <div className="hidden md:block text-right shrink-0">
                        <p className="text-xs text-slate-500 font-mono">{e.reference}</p>
                        <p className="text-xs text-slate-400">{formatIst(e.createdAt)}</p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-slate-500 shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {pagination.pages > 1 && (
            <div className="px-5 sm:px-6 py-3 border-t border-slate-200 flex items-center justify-between text-sm text-slate-600">
              <span>
                Page {pagination.page} of {pagination.pages} · {pagination.total} enquiries
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage((p) => p - 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:opacity-50"
                >
                  <ChevronLeft className="w-4 h-4" /> Previous
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.pages || loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 disabled:opacity-50"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {openEnquiry && <EnquiryDrawer key={openEnquiry._id} enquiry={openEnquiry} onClose={closeDrawer} onSaved={handleSaved} />}
    </AdminLayout>
  );
};

export default AdminProgramEnquiries;
