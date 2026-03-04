import { useEffect, useRef, useState } from "react";
import { BrowserMultiFormatReader } from "@zxing/browser";

import "./App.css";
import supabase from "./supabase";

type Registration = {
  id: string;
  name: string;
  user_id: string; // gmail
  roll_no: string;
  registration_no: string;
  department: string;
  category: string;
  phone: string;
  attended: boolean;
  id_card_url: string;
};

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const controlsRef = useRef<any>(null);

  const [activeTab, setActiveTab] = useState<"scanner" | "list">("scanner");
  const [registration, setRegistration] = useState<Registration | null>(null);
  const [registrations, setRegistrations] = useState<Registration[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const PAGE_SIZE = 1000;

  useEffect(() => {
    if (activeTab === "scanner" && !registration) {
      startScanner();
    } else {
      stopScanner();
    }
    return () => {
      stopScanner();
    };
  }, [registration, activeTab]);

  useEffect(() => {
    if (activeTab === "list") {
      fetchAllRegistrations();
    }
  }, [activeTab, page]);

  useEffect(() => {
    if (activeTab === "list") {
      const handler = setTimeout(() => {
        if (page !== 0) {
          setPage(0);
        } else {
          fetchAllRegistrations();
        }
      }, 400);
      return () => clearTimeout(handler);
    }
  }, [searchTerm]);

  const startScanner = async () => {
    try {
      const reader = new BrowserMultiFormatReader();

      if (videoRef.current) {
        controlsRef.current = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          async (result) => {
            if (result && !loading) {
              const text = result.getText();
              console.log("Scanned:", text);

              // 1. STOP immediately to prevent loops
              stopScanner();

              // 2. Process the ID
              await fetchRegistration(text);
            }
          },
        );
      }
    } catch (err) {
      console.error("Scanner error:", err);
    }
  };

  const stopScanner = () => {
    if (controlsRef.current) {
      controlsRef.current.stop();
      controlsRef.current = null;
    }

    if (videoRef.current?.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach((track) => track.stop());
      videoRef.current.srcObject = null;
    }
  };

  const fetchAllRegistrations = async () => {
    setLoading(true);
    const from = page * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    let query = supabase
      .from("registrations")
      .select("*", { count: "exact" })
      .order("id", { ascending: true });

    if (searchTerm) {
      // Basic server side search if searchTerm is provided
      // ilike works on string columns
      query = query.or(
        `name.ilike.%${searchTerm}%,id.ilike.%${searchTerm}%,user_id.ilike.%${searchTerm}%,roll_no.ilike.%${searchTerm}%,phone.ilike.%${searchTerm}%`,
      );
    }

    const { data, error, count } = await query.range(from, to);

    if (error) {
      console.error(error);
    } else {
      setRegistrations(data || []);
      setTotalCount(count || 0);
    }
    setLoading(false);
  };

  const fetchRegistration = async (id: string) => {
    setLoading(true);

    const { data, error } = await supabase
      .from("registrations")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      console.error(error);
      alert("Registration not found");
      setLoading(false);
      return;
    }

    setRegistration(data);
    setLoading(false);
  };

  const markAsAttended = async () => {
    if (!registration) return;

    const { error } = await supabase
      .from("registrations")
      .update({ attended: true })
      .eq("id", registration.id);

    if (error) {
      console.error(error);
      alert("Failed to update attendance");
      return;
    }

    alert("Marked as attended ✅");

    setRegistration({ ...registration, attended: true });
  };

  const reset = () => {
    setRegistration(null);
  };

  const exportToCSV = async () => {
    setLoading(true);
    // Fetch ALL records for export
    const { data: allData, error } = await supabase
      .from("registrations")
      .select("*")
      .order("id", { ascending: true });

    if (error || !allData) {
      console.error(error);
      alert("Failed to fetch data for export");
      setLoading(false);
      return;
    }

    const headers = [
      "ID",
      "Name",
      "Email",
      "Roll No",
      "Reg No",
      "Dept",
      "Category",
      "Phone",
      "Attended",
    ];
    const rows = allData.map((r) => [
      `"${r.id}"`,
      `"${r.name?.replace(/"/g, '""') || ""}"`,
      `"${r.user_id || ""}"`,
      `"${r.roll_no || ""}"`,
      `"${r.registration_no || ""}"`,
      `"${r.department || ""}"`,
      `"${r.category || ""}"`,
      `"${r.phone || ""}"`,
      `"${r.attended ? "Yes" : "No"}"`,
    ]);
    const csvContent = [headers, ...rows].map((e) => e.join(",")).join("\n");
    const blob = new Blob(["\ufeff", csvContent], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "participants_full.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setLoading(false);
  };

  return (
    <main className="app">
      <header className="header">
        <h1>Event Admin</h1>
        <div className="tabs">
          <button
            className={`tab-btn ${activeTab === "scanner" ? "active" : ""}`}
            onClick={() => setActiveTab("scanner")}
          >
            Scanner
          </button>
          <button
            className={`tab-btn ${activeTab === "list" ? "active" : ""}`}
            onClick={() => setActiveTab("list")}
          >
            List
          </button>
        </div>
      </header>

      {activeTab === "scanner" && (
        <section className="view-container">
          <p className="tab-hint">
            {loading
              ? "Checking registration..."
              : registration
                ? "Verify participant details"
                : "Align the QR code within the scanner frame"}
          </p>

          {!registration && (
            <div className="scanner-container">
              <video
                ref={videoRef}
                className="video-feed"
                playsInline
                muted
                autoPlay
              />
              <div className="scanner-overlay">
                <div className="scan-box">
                  <div className="corner corner-tl" />
                  <div className="corner corner-tr" />
                  <div className="corner corner-bl" />
                  <div className="corner corner-br" />
                  <div className="scanning-line" />
                </div>
              </div>
            </div>
          )}

          {registration && (
            <div className="info-card">
              <div className="profile-image-container">
                <img
                  src={registration.id_card_url}
                  alt="Profile"
                  className="profile-image"
                />
              </div>
              <div className="details">
                <h2>{registration.name}</h2>
                <div
                  className={`status-tag ${registration.attended ? "attended" : "pending"}`}
                >
                  <div className="dot" />
                  {registration.attended
                    ? "Already Attended"
                    : "Not Checked In"}
                </div>

                <div className="actions">
                  {!registration.attended && (
                    <button className="primary-btn" onClick={markAsAttended}>
                      Confirm Entry
                    </button>
                  )}
                  <button className="secondary-btn" onClick={reset}>
                    Scan Next
                  </button>
                </div>
              </div>
            </div>
          )}

          {!registration && (
            <div className="status-badge" style={{ marginTop: "2rem" }}>
              <div className="pulse" />
              <span>{loading ? "Processing..." : "Scanner Ready"}</span>
            </div>
          )}
        </section>
      )}

      {activeTab === "list" && (
        <section className="view-container">
          <div className="list-controls">
            <div className="search-wrapper">
              <input
                type="text"
                placeholder="Search participants..."
                className="search-input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
              <span className="search-stats">
                Showing {registrations.length} of {totalCount}
              </span>
            </div>

            <div className="pagination">
              <button
                className="page-btn"
                disabled={page === 0 || loading}
                onClick={() => setPage(page - 1)}
              >
                Prev
              </button>
              <span className="page-info">Page {page + 1}</span>
              <button
                className="page-btn"
                disabled={(page + 1) * PAGE_SIZE >= totalCount || loading}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>

            <button
              className="export-btn"
              onClick={exportToCSV}
              disabled={registrations.length === 0}
            >
              Export CSV
            </button>
          </div>

          <div className="table-wrapper">
            <table className="participants-table">
              <thead>
                <tr>
                  <th>id</th>
                  <th>name</th>
                  <th>user_id</th>
                  <th>roll_no</th>
                  <th>registration_no</th>
                  <th>department</th>
                  <th>category</th>
                  <th>phone</th>
                  <th>attended</th>
                  <th>id_card_url</th>
                </tr>
              </thead>
              <tbody>
                {loading && registrations.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      style={{ textAlign: "center", padding: "2rem" }}
                    >
                      Loading participants...
                    </td>
                  </tr>
                ) : (
                  <>
                    {registrations.map((r) => (
                      <tr key={r.id}>
                        <td className="id-cell">{r.id}</td>
                        <td className="name-cell">{r.name}</td>
                        <td className="small-cell">{r.user_id}</td>
                        <td className="small-cell">{r.roll_no}</td>
                        <td className="small-cell">{r.registration_no}</td>
                        <td className="small-cell">{r.department}</td>
                        <td className="small-cell">{r.category}</td>
                        <td className="small-cell">{r.phone}</td>
                        <td>
                          <span
                            className={`badge ${r.attended ? "attended" : "pending"}`}
                          >
                            {r.attended ? "Attended" : "Pending"}
                          </span>
                        </td>
                        <td>
                          <button
                            className="view-btn"
                            onClick={() => setPreviewImage(r.id_card_url)}
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    ))}
                    {registrations.length === 0 && (
                      <tr>
                        <td
                          colSpan={10}
                          style={{ textAlign: "center", padding: "2rem" }}
                        >
                          {searchTerm
                            ? "No results found"
                            : "No participants found"}
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {previewImage && (
        <div className="modal-overlay" onClick={() => setPreviewImage(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <button
              className="close-modal"
              onClick={() => setPreviewImage(null)}
            >
              ×
            </button>
            <img
              src={previewImage}
              alt="ID Card Preview"
              className="preview-img"
            />
          </div>
        </div>
      )}
    </main>
  );
}
