
import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  Users,
  FileText,
  MessageSquareWarning,
  Megaphone,
  Search,
  Plus,
  Menu,
  X,
  LogOut,
  ClipboardList,
  CalendarDays,
  MapPin,
  Copy,
  Printer,
  KeyRound
} from 'lucide-react';

const API = '/api';

async function api(path, token, options = {}) {
  const response = await fetch(`${API}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || 'Request failed.');
  }

  return data;
}

function App() {
  const [auth, setAuth] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('bms_auth'));
    } catch {
      return null;
    }
  });

  const [page, setPage] = useState('Dashboard');
  const [mobile, setMobile] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const [residents, setResidents] = useState([]);
  const [requests, setRequests] = useState([]);
  const [incidents, setIncidents] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [projects, setProjects] = useState([]);

  const [modal, setModal] = useState(null);
  const [query, setQuery] = useState('');
  const [selectedComplaint, setSelectedComplaint] = useState(null);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [credentials, setCredentials] = useState(null);

  const chairman = auth?.user?.role === 'chairman';
  const isResident = auth?.user?.role === 'resident';
  const token = auth?.token;

  const load = async () => {
    setLoading(true);
    setError('');

    try {
      const paths = chairman
        ? ['/chairman/complaints', '/projects', '/announcements']
        : ['/residents', '/requests', '/incidents', '/announcements', '/projects'];

      const data = await Promise.all(
        paths.map(p => api(p, token))
      );

      if (chairman) {
        setIncidents(data[0]);
        setProjects(data[1]);
        setAnnouncements(data[2]);
      } else {
        setResidents(data[0]);
        setRequests(data[1]);
        setIncidents(data[2]);
        setAnnouncements(data[3]);
        setProjects(data[4]);
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token && !isResident) load();
  }, [token]);

  const logout = () => {
    localStorage.removeItem('bms_auth');
    setAuth(null);
    setPage('Dashboard');
    setSelectedComplaint(null);
  };

  const run = async fn => {
    try {
      await fn();
      await load();
      setModal(null);
    } catch (e) {
      alert(e.message);
    }
  };

  const add = (path, data) => run(async () => {
    await api(path, token, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  });

  const addResident = async data => {
    try {
      const r = await api('/residents', token, {
        method: 'POST',
        body: JSON.stringify(data)
      });
      await load();
      setModal(null);
      setCredentials({ name: r.name, ...r.credentials });
    } catch (e) {
      alert(e.message);
    }
  };

  const accountFor = async r => {
    if (
      r.username &&
      !confirm('Generate a NEW temporary password for ' + r.name + '? The old password will stop working.')
    ) return;

    try {
      const d = await api('/residents/' + r.id + '/account', token, { method: 'POST' });
      await load();
      setCredentials({ name: d.name, ...d.credentials });
    } catch (e) {
      alert(e.message);
    }
  };

  const change = async (path, id, status) => run(async () => {
    await api(`${path}/${id}`, token, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  });

  const remove = async (path, id) => {
    if (confirm('Delete this record?')) {
      run(async () => {
        await api(`${path}/${id}`, token, {
          method: 'DELETE'
        });
      });
    }
  };

  const nav = chairman
    ? [
        ['Dashboard', LayoutDashboard],
        ['Announcements', Megaphone],
        ['Projects', ClipboardList],
        ['Secretary Reports', MessageSquareWarning]
      ]
    : [
        ['Dashboard', LayoutDashboard],
        ['Residents', Users],
        ['Certificate Requests', FileText],
        ['Complaints & Blotter', MessageSquareWarning],
        ['Projects', ClipboardList],
        ['Announcements', Megaphone]
      ];

  const filtered = residents.filter(r =>
    (r.name + ' ' + r.address + ' ' + r.phone)
      .toLowerCase()
      .includes(query.toLowerCase())
  );

  const pending = requests.filter(x => x.status === 'Pending').length;

  if (!auth) {
    return (
      <Login
        onLogin={a => {
          localStorage.setItem('bms_auth', JSON.stringify(a));
          setAuth(a);
        }}
      />
    );
  }

  if (isResident) {
    return (
      <ResidentPortal
        auth={auth}
        onAuth={a => {
          localStorage.setItem('bms_auth', JSON.stringify(a));
          setAuth(a);
        }}
        logout={logout}
      />
    );
  }

  return (
    <div className="app-shell">

      <aside className={`sidebar ${mobile ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">B</div>

          <div>
            <b>BARANGAY</b>
            <span>Management System</span>
          </div>

          <button
            className="close-mobile"
            onClick={() => setMobile(false)}
          >
            <X size={18} />
          </button>
        </div>

        <div className="side-label">
          {chairman ? 'CHAIRMAN PORTAL' : 'SECRETARY PORTAL'}
        </div>

        <nav>
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              className={page === label ? 'nav-item active' : 'nav-item'}
              onClick={() => {
                setPage(label);
                setMobile(false);
              }}
            >
              <Icon size={18} />
              <span>{label}</span>

              {!chairman &&
                label === 'Certificate Requests' &&
                pending > 0 && <small>{pending}</small>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="barangay-chip">
            <MapPin size={16} />

            <div>
              <b>Barangay San Isidro</b>
              <span>
                {chairman ? 'Chairman account' : 'Secretary account'}
              </span>
            </div>
          </div>

          <span className="version">
            Role-based portal • v2.0
          </span>
        </div>
      </aside>

      {mobile && (
        <div
          className="scrim"
          onClick={() => setMobile(false)}
        />
      )}

      <main className="main">

        <header className="topbar">
          <button
            className="mobile-menu"
            onClick={() => setMobile(true)}
          >
            <Menu />
          </button>

          <div>
            <span className="eyebrow">
              BARANGAY SAN ISIDRO
            </span>
            <h1>{page}</h1>
          </div>

          <div className="top-actions">
            <div className="user">
              <div className="avatar">
                {chairman ? 'CH' : 'SC'}
              </div>

              <div>
                <b>{auth.user.name}</b>
                <span>
                  {chairman
                    ? 'Barangay Chairman'
                    : 'Barangay Secretary'}
                </span>
              </div>
            </div>

            <button
              className="icon-btn"
              title="Log out"
              onClick={logout}
            >
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <div className="content">

          {error && (
            <div className="error-banner">{error}</div>
          )}

          {loading ? (
            <section className="panel">
              <div className="empty">Loading records...</div>
            </section>
          ) : (
            <>

              {page === 'Dashboard' && (
                <Dashboard
                  chairman={chairman}
                  residents={residents}
                  requests={requests}
                  incidents={incidents}
                  announcements={announcements}
                  projects={projects}
                  setPage={setPage}
                />
              )}

              {page === 'Residents' && !chairman && (
                <>
                  <PageIntro
                    title="Resident Records"
                    desc="Manage barangay resident information."
                    action="Add Resident"
                    click={() => setModal('resident')}
                  />

                  <section className="panel">
                    <div className="toolbar">
                      <div className="searchbox">
                        <Search size={17} />

                        <input
                          placeholder="Search name, address or phone..."
                          value={query}
                          onChange={e => setQuery(e.target.value)}
                        />
                      </div>

                      <span className="muted">
                        {filtered.length} residents
                      </span>
                    </div>

                    <div className="table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>NAME</th>
                            <th>AGE / SEX</th>
                            <th>ADDRESS</th>
                            <th>PHONE</th>
                            <th>STATUS</th>
                            <th>ACCOUNT</th>
                            <th>ACTION</th>
                          </tr>
                        </thead>

                        <tbody>
                          {filtered.map(r => (
                            <tr key={r.id}>
                              <td className="person">{r.name}</td>
                              <td>{r.age} / {r.sex}</td>
                              <td>{r.address}</td>
                              <td>{r.phone}</td>
                              <td><Status value={r.status} /></td>
                              <td>
                                {r.username && <div><small>{r.username}</small></div>}
                                <button
                                  className="small-icon"
                                  onClick={() => accountFor(r)}
                                >
                                  {r.username ? 'Reset password' : 'Create account'}
                                </button>
                              </td>
                              <td>
                                <button
                                  className="small-icon danger"
                                  onClick={() => remove('/residents', r.id)}
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                </>
              )}

             
{page === 'Certificate Requests' && !chairman && (
  <>
    <PageIntro
      title="Certificate Requests"
      desc="Create and process resident document applications."
      action="New Request"
      click={() => setModal('request')}
    />

    <section className="panel">
      <DataTable
        heads={['RESIDENT', 'DOCUMENT', 'DATE', 'STATUS', 'ACTION']}
        rows={requests.map(r => (
          <>
            <td className="person">{r.resident}</td>
            <td>{r.type}</td>
            <td>{r.date}</td>
            <td><Status value={r.status} /></td>
            <td>
             <button
  className="small-icon"
  style={{ border: '1px solid #d1d5db', borderRadius: '5px' }}
  onClick={() => setSelectedRequest(r)}
>
  View Details
</button>

              <select
                className="status-select"
                value={r.status}
                onChange={e =>
                  change('/requests', r.id, e.target.value)
                }
              >
                <option>Pending</option>
                <option>Approved</option>
                <option>Ready for Release</option>
                <option>Released</option>
                <option>Rejected</option>
              </select>
            </td>
          </>
        ))}
      />
    </section>
  </>
)}

                 
     

              {page === 'Complaints & Blotter' && !chairman && (
                <>
                  <PageIntro
                    title="Complaints & Blotter"
                    desc="Record complaints and forward reports to the chairman."
                    action="Record Complaint"
                    click={() => setModal('incident')}
                  />

                  <section className="panel">
                    <DataTable
                      heads={[
                        'REPORTER',
                        'TYPE',
                        'DATE',
                        'DETAILS',
                        'STATUS',
                        'ACTION'
                      ]}
                      rows={incidents.map(i => (
                        <>
                          <td className="person">{i.reporter}</td>
                          <td>{i.type}</td>
                          <td>{i.date}</td>
                          <td>{i.details}</td>
                          <td><Status value={i.status} /></td>
                          <td>
                            <button
                              className="small-icon"
                              onClick={() => setSelectedComplaint(i)}
                            >
                              View Details
                            </button>

                            <select
                              className="status-select"
                              value={i.status}
                              onChange={e =>
                                change('/incidents', i.id, e.target.value)
                              }
                            >
                              <option>Draft</option>
                              <option>Sent to Chairman</option>
                              <option>Under Review</option>
                              <option>Resolved</option>
                              <option>Referred</option>
                            </select>
                          </td>
                        </>
                      ))}
                    />
                  </section>
                </>
              )}

              {page === 'Secretary Reports' && chairman && (
                <>
                  <PageIntro
                    title="Complaints from Secretary"
                    desc="Reports forwarded by the secretary for your review."
                  />

                  <section className="panel">
                    <DataTable
                      heads={[
                        'REPORTER',
                        'TYPE',
                        'DATE',
                        'DETAILS',
                        'STATUS',
                        'ACTION'
                      ]}
                      rows={incidents.map(i => (
                        <>
                          <td className="person">{i.reporter}</td>
                          <td>{i.type}</td>
                          <td>{i.date}</td>
                          <td>{i.details}</td>
                          <td><Status value={i.status} /></td>
                          <td>
                            <button
                              className="small-icon"
                              onClick={() => setSelectedComplaint(i)}
                            >
                              View Details
                            </button>

                            <select
                              className="status-select"
                              value={i.status}
                              onChange={e =>
                                change('/incidents', i.id, e.target.value)
                              }
                            >
                              <option>Sent to Chairman</option>
                              <option>Under Review</option>
                              <option>Resolved</option>
                              <option>Referred</option>
                            </select>
                          </td>
                        </>
                      ))}
                    />

                    {!incidents.length && (
                      <Empty text="No complaints have been sent by the secretary yet." />
                    )}
                  </section>
                </>
              )}

              {page === 'Projects' && (
                <>
                  <PageIntro
                    title={
                      chairman
                        ? 'Barangay Projects'
                        : 'Projects & Activities'
                    }
                    desc={
                      chairman
                        ? 'Review current and upcoming barangay projects.'
                        : 'Submit project proposals and track barangay activities.'
                    }
                    action={chairman ? 'Add Project' : 'Submit Project'}
                    click={() => setModal('project')}
                  />

                  <div className="announcement-grid">
                    {projects.map(p => (
                      <article className="announcement-card" key={p.id}>
                        <div className="announcement-icon">
                          <ClipboardList size={20} />
                        </div>

                        <div className="announcement-date">
                          {p.target_date} · <Status value={p.status} />
                        </div>

                        <h3>{p.title}</h3>
                        <p>{p.description}</p>

                        <small className="muted">
                          Submitted by: {p.submitted_by || 'Secretary'}
                        </small>

                        {chairman && (
                          <div className="project-actions">
                            <select
                              className="status-select"
                              value={p.status}
                              onChange={e =>
                                change('/projects', p.id, e.target.value)
                              }
                            >
                              <option>Proposed</option>
                              <option>Approved</option>
                              <option>Ongoing</option>
                              <option>Completed</option>
                              <option>On Hold</option>
                            </select>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>

                  {!projects.length && (
                    <Empty text="No projects have been submitted yet." />
                  )}
                </>
              )}

              {page === 'Announcements' && (
                <>
                  <PageIntro
                    title="Announcements"
                    desc={
                      chairman
                        ? 'Post announcements that will appear in the secretary portal.'
                        : 'Announcements posted by the chairman and visible to barangay staff.'
                    }
                    action={chairman ? 'Post Announcement' : null}
                    click={() => setModal('announcement')}
                  />

                  <div className="announcement-grid">
                    {announcements.map(a => (
                      <article className="announcement-card" key={a.id}>
                        <div className="announcement-icon">
                          <Megaphone size={20} />
                        </div>

                        <div className="announcement-date">
                          {a.date} · Posted by {a.posted_by || 'Chairman'}
                        </div>

                        <h3>{a.title}</h3>
                        <p>{a.body}</p>
                      </article>
                    ))}
                  </div>

                  {!announcements.length && (
                    <Empty text="No announcements posted yet." />
                  )}
                </>
              )}

            </>
          )}

          <footer>
            © 2026 Barangay San Isidro •{' '}
            {chairman ? 'Chairman Portal' : 'Secretary Portal'}
            <span>Role-based access</span>
          </footer>
        </div>
      </main>

      {selectedComplaint && (
        <ComplaintDetails
          complaint={selectedComplaint}
          token={token}
          isChairman={chairman}
          close={() => setSelectedComplaint(null)}
        />
      )}
      {selectedRequest && (
  <RequestDetails
    request={selectedRequest}
    close={() => setSelectedRequest(null)}
  />
)}

      {credentials && (
        <CredentialsModal
          info={credentials}
          close={() => setCredentials(null)}
        />
      )}

      {modal && (
        <RecordModal
          type={modal}
          close={() => setModal(null)}
          submit={data => {
            const routes = {
              resident: '/residents',
              request: '/requests',
              incident: '/incidents',
              announcement: '/announcements',
              project: '/projects'
            };

            if (modal === 'resident') return addResident(data);
            add(routes[modal], data);
          }}
        />
      )}

    </div>
  );
}

// ========================================
// COMPLAINT DETAILS AND EVIDENCE
// ========================================

function ComplaintDetails({ complaint, token, isChairman, close }) {
  const [attachments, setAttachments] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState('');

  const loadAttachments = async () => {
    try {
      const data = await api(
        `/incidents/${complaint.id}/attachments`,
        token
      );

      setAttachments(Array.isArray(data) ? data : data.attachments || []);
      setFileError('');
    } catch (e) {
      setFileError(e.message);
    }
  };

  useEffect(() => {
    loadAttachments();
  }, [complaint.id]);

  const uploadEvidence = async e => {
    e.preventDefault();

    if (!selectedFiles.length) {
      setFileError('Please select at least one file.');
      return;
    }

    if (selectedFiles.length > 5) {
      setFileError('You can upload a maximum of 5 files.');
      return;
    }

    const formData = new FormData();

    selectedFiles.forEach(file => {
      formData.append('attachments', file);
    });

    const form = e.currentTarget;

    setUploading(true);
    setFileError('');

    try {
      const response = await fetch(
        `/api/incidents/${complaint.id}/attachments`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`
          },
          body: formData
        }
      );

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(data.error || 'Upload failed.');
      }

      setSelectedFiles([]);
      form.reset();

      await loadAttachments();

      alert('Evidence uploaded successfully!');
    } catch (err) {
      setFileError(err.message);
    } finally {
      setUploading(false);
    }
  };

  const openEvidence = async (file, download = false) => {
    const newTab = download ? null : window.open('', '_blank');

    try {
      const response = await fetch(
        `/api/incidents/${complaint.id}/attachments/${file.id}`,
        {
          headers: {
            Authorization: `Bearer ${token}`
          }
        }
      );

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Unable to open file.');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);

      if (download) {
        const link = document.createElement('a');

        link.href = url;
        link.download = file.original_name;

        document.body.appendChild(link);
        link.click();
        link.remove();

        setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 60000);
      } else if (newTab) {
        newTab.location.href = url;

        setTimeout(() => {
          window.URL.revokeObjectURL(url);
        }, 60000);
      } else {
        window.URL.revokeObjectURL(url);
        throw new Error('Please allow pop-ups to view evidence.');
      }
    } catch (err) {
      if (newTab && !newTab.closed) {
        newTab.close();
      }

      setFileError(err.message);
    }
  };

  const cardStyle = {
    background: '#ffffff',
    border: '1px solid #e2e8f0',
    borderRadius: '12px',
    padding: '22px',
    marginBottom: '18px'
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        background: '#f1f5f9',
        overflowY: 'auto',
        padding: '24px'
      }}
    >
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '12px',
            marginBottom: '22px'
          }}
        >
          <div>
            <span style={{ color: '#64748b', fontSize: '13px' }}>
              BARANGAY SAN ISIDRO
            </span>

            <h1 style={{ margin: '5px 0' }}>
              Complaint Details
            </h1>
          </div>

          <button
            type="button"
            className="secondary-btn"
            onClick={close}
          >
            ✕ Close
          </button>
        </div>

        <section style={cardStyle}>
          <h2 style={{ marginTop: 0 }}>
            Complaint Information
          </h2>

          <p>
            <strong>Reporter:</strong> {complaint.reporter}
          </p>

          <p>
            <strong>Complaint Type:</strong> {complaint.type}
          </p>

          <p>
            <strong>Date Reported:</strong> {complaint.date}
          </p>

          <p>
            <strong>Status:</strong> {complaint.status}
          </p>

          <div>
            <strong>Complaint Details:</strong>

            <p style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6 }}>
              {complaint.details}
            </p>
          </div>
        </section>

        <section style={cardStyle}>
          <h2 style={{ marginTop: 0 }}>
            <span style={{ marginRight: '8px' }}>📎</span>
            Complaint Evidence / Proof
          </h2>

          <p style={{ color: '#64748b' }}>
            Photos and documents submitted as supporting evidence.
          </p>

          {!isChairman && (
            <form
              onSubmit={uploadEvidence}
              style={{
                background: '#f8fafc',
                padding: '18px',
                borderRadius: '10px',
                marginBottom: '22px'
              }}
            >
              <label
                style={{
                  display: 'block',
                  fontWeight: 600,
                  marginBottom: '10px'
                }}
              >
                Upload Evidence
              </label>

              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,.pdf"
                onChange={e => {
                  setSelectedFiles(
                    Array.from(e.target.files || [])
                  );
                  setFileError('');
                }}
              />

              <p style={{ color: '#64748b', fontSize: '13px' }}>
                JPG, PNG, WEBP or PDF. Maximum 5 files, 5 MB each.
              </p>

              {selectedFiles.length > 0 && (
                <p style={{ fontSize: '13px' }}>
                  {selectedFiles.length} file(s) selected
                </p>
              )}

              <button
                className="primary-btn"
                type="submit"
                disabled={uploading || selectedFiles.length === 0}
              >
                {uploading ? 'Uploading...' : 'Upload Evidence'}
              </button>
            </form>
          )}

          {fileError && (
            <p style={{ color: '#dc2626' }}>
              {fileError}
            </p>
          )}

          {attachments.length === 0 ? (
            <p style={{ color: '#94a3b8' }}>
              No evidence has been uploaded for this complaint.
            </p>
          ) : (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '12px'
              }}
            >
              {attachments.map(file => (
                <div
                  key={file.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '12px',
                    padding: '15px',
                    border: '1px solid #e2e8f0',
                    borderRadius: '9px'
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px'
                    }}
                  >
                    <span style={{ fontSize: '25px' }}>
                      {file.mime_type === 'application/pdf'
                        ? '📄'
                        : '🖼️'}
                    </span>

                    <div>
                      <strong>{file.original_name}</strong>

                      <p
                        style={{
                          margin: '5px 0',
                          color: '#64748b',
                          fontSize: '12px'
                        }}
                      >
                        {(file.file_size / 1024).toFixed(1)} KB
                        {' · '}
                        Uploaded by {file.uploaded_by}
                      </p>

                      <small style={{ color: '#64748b' }}>
                        {file.uploaded_at || file.created_at}
                      </small>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => openEvidence(file, false)}
                    >
                      View
                    </button>

                    <button
                      type="button"
                      className="secondary-btn"
                      onClick={() => openEvidence(file, true)}
                    >
                      Download
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

      </div>
    </div>
  );
}

function RequestDetails({ request, close }) {
  const details = [
    ['Full Name', request.resident],
    ['Complete Address', request.address],
    ['Age', request.age],
    ['Sex', request.sex],
    ['Contact Number', request.contact_number],
    ['Certificate Type', request.type],
    ['Purpose', request.purpose],
    ['Date Requested', request.date],
    ['Request Status', request.status]
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1100,
        background: 'rgba(15, 23, 42, 0.65)',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        padding: '20px',
        overflowY: 'auto'
      }}
    >
      <div
        style={{
          background: '#ffffff',
          width: '100%',
          maxWidth: '650px',
          borderRadius: '14px',
          padding: '25px',
          maxHeight: '90vh',
          overflowY: 'auto'
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '20px'
          }}
        >
          <div>
            <span style={{ color: '#64748b', fontSize: '12px' }}>
              BARANGAY SAN ISIDRO
            </span>
            <h2 style={{ margin: '5px 0' }}>
              Applicant Information
            </h2>
          </div>

          <button
            type="button"
            className="secondary-btn"
            onClick={close}
          >
            ✕ Close
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '15px'
          }}
        >
          {details.map(([label, value]) => (
            <div
              key={label}
              style={{
                padding: '14px',
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '9px'
              }}
            >
              <small style={{ color: '#64748b' }}>
                {label}
              </small>

              <p
                style={{
                  margin: '6px 0 0',
                  fontWeight: 600,
                  overflowWrap: 'anywhere'
                }}
              >
                {value ?? 'Not available'}
              </p>
            </div>
          ))}
        </div>

        <div style={{ marginTop: '22px', textAlign: 'right' }}>
          <button
            type="button"
            className="primary-btn"
            onClick={close}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}


// ========================================
// LOGIN
// ========================================

function Login({ onLogin }) {
  const [username, setUsername] = useState('chairman');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setError('');

    try {
      const r = await api('/auth/login', null, {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });

      onLogin(r);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="brand-mark login-mark">B</div>

        <span className="eyebrow">
          BARANGAY SAN ISIDRO
        </span>

        <h1>Management Portal</h1>

        <p>
          Sign in using your assigned barangay account.
        </p>

        {error && (
          <div className="error-banner">{error}</div>
        )}

        <label>
          Username

          <input
            value={username}
            onChange={e => setUsername(e.target.value)}
            required
            autoComplete="username"
          />
        </label>

        <label>
          Password

          <input
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
            autoComplete="current-password"
          />
        </label>

        <button
          className="primary-btn login-submit"
          disabled={busy}
        >
          {busy ? 'Signing in...' : 'Sign In'}
        </button>

        <small>
          Demo accounts are listed in the project README after database setup.
        </small>
      </form>
    </div>
  );
}

// ========================================
// DASHBOARD
// ========================================

function Dashboard({
  chairman,
  residents,
  requests,
  incidents,
  announcements,
  projects,
  setPage
}) {
  const stats = chairman
    ? [
        ['Secretary Reports', incidents.length, MessageSquareWarning],
        ['Projects', projects.length, ClipboardList],
        ['Announcements', announcements.length, Megaphone]
      ]
    : [
        ['Registered Residents', residents.length, Users],
        ['Certificate Requests', requests.length, FileText],
        [
          'Pending Requests',
          requests.filter(r => r.status === 'Pending').length,
          CalendarDays
        ],
        ['Complaints', incidents.length, MessageSquareWarning]
      ];

  return (
    <>
      <div className="welcome">
        <div>
          <h2>
            Welcome, {chairman ? 'Chairman' : 'Secretary'} 
          </h2>

          <p>
            {chairman
              ? 'Review reports, monitor projects, and communicate with barangay staff.'
              : 'Manage resident services and send important reports to the chairman.'}
          </p>
        </div>

        <span className="date-pill">
          {new Date().toLocaleDateString('en-PH', {
            weekday: 'long',
            month: 'long',
            day: 'numeric',
            year: 'numeric'
          })}
        </span>
      </div>

      <div className="stats-grid">
        {stats.map(([label, value, Icon]) => (
          <div className="stat-card" key={label}>
            <div className="stat-icon blue">
              <Icon size={21} />
            </div>

            <div>
              <span>{label}</span>
              <strong>{value}</strong>
            </div>
          </div>
        ))}
      </div>

      {chairman ? (
        <div className="dashboard-grid">
          <Preview
            title="Latest Secretary Reports"
            items={incidents.map(i => ({
              title: `${i.type} — ${i.reporter}`,
              body: i.details,
              date: i.date
            }))}
            empty="No reports received."
          />

          <Preview
            title="Upcoming Projects"
            items={projects.map(p => ({
              title: p.title,
              body: p.description,
              date: p.target_date
            }))}
            empty="No projects submitted."
          />
        </div>
      ) : (
        <div className="dashboard-grid">
          <Preview
            title="Recent Certificate Requests"
            items={requests.slice(0, 5).map(r => ({
              title: `${r.type} — ${r.resident}`,
              body: r.status,
              date: r.date
            }))}
            empty="No certificate requests."
          />

          <Preview
            title="Chairman's Announcements"
            items={announcements.slice(0, 5).map(a => ({
              title: a.title,
              body: a.body,
              date: a.date
            }))}
            empty="No announcements yet."
          />
        </div>
      )}

      <section className="panel">
        <div className="panel-head">
          <div>
            <h3>
              {chairman
                ? 'Chairman Quick Access'
                : 'Secretary Quick Access'}
            </h3>

            <p>Go to your portal modules</p>
          </div>
        </div>

        <div className="quick-links">
          {(chairman
            ? ['Announcements', 'Projects', 'Secretary Reports']
            : [
                'Residents',
                'Certificate Requests',
                'Complaints & Blotter',
                'Projects',
                'Announcements'
              ]
          ).map(x => (
            <button
              className="quick-link"
              onClick={() => setPage(x)}
              key={x}
            >
              {x} →
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

// ========================================
// PREVIEW
// ========================================

function Preview({ title, items, empty }) {
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h3>{title}</h3>
          <p>Latest updates</p>
        </div>
      </div>

      {items.length ? (
        items.slice(0, 5).map((x, i) => (
          <div className="news-row" key={i}>
            <div className="news-dot">
              <ClipboardList size={16} />
            </div>

            <div>
              <b>{x.title}</b>
              <p>{x.body}</p>
              <small>{x.date}</small>
            </div>
          </div>
        ))
      ) : (
        <Empty text={empty} />
      )}
    </section>
  );
}

// ========================================
// PAGE INTRO
// ========================================

function PageIntro({ title, desc, action, click }) {
  return (
    <div className="page-intro">
      <div>
        <h2>{title}</h2>
        <p>{desc}</p>
      </div>

      {action && (
        <button className="primary-btn" onClick={click}>
          <Plus size={17} />
          {action}
        </button>
      )}
    </div>
  );
}

// ========================================
// DATA TABLE
// ========================================

function DataTable({ heads, rows }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {heads.map(h => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>

        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>{row}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ========================================
// STATUS
// ========================================

function Status({ value }) {
  let c = [
    'Approved',
    'Ready for Release',
    'Released',
    'Resolved',
    'Completed',
    'Active'
  ].includes(value)
    ? 'success'
    : [
        'Pending',
        'Under Review',
        'Sent to Chairman',
        'Proposed',
        'Ongoing'
      ].includes(value)
        ? 'warning'
        : 'neutral';

  return (
    <span className={`status ${c}`}>
      <i />
      {value}
    </span>
  );
}

// ========================================
// EMPTY
// ========================================

function Empty({ text }) {
  return <div className="empty">{text}</div>;
}

// ========================================
// RECORD MODAL
// ========================================

function RecordModal({ type, close, submit }) {
  const [form, setForm] = useState({});
  const [busy, setBusy] = useState(false);

  const configs = {
    resident: {
      title: 'Add Resident',
      fields: [
        ['name', 'Full name', 'text'],
        ['age', 'Age', 'number'],
        ['sex', 'Sex', 'select:Male,Female,Other'],
        ['address', 'Complete address', 'text'],
        ['phone', 'Contact number', 'tel']
      ]
    },

   
request: {
  title: 'New Certificate Request',
  fields: [
    ['resident', 'Resident full name', 'text'],
    ['address', 'Complete address', 'text'],
    ['age', 'Age', 'number'],
    ['sex', 'Sex', 'select:Male,Female,Other'],
    ['contact_number', 'Contact number', 'tel'],
    [
      'type',
      'Document type',
      'select:Barangay Clearance,Certificate of Residency,Certificate of Indigency,Certificate of Good Moral Character'
    ]
  ]
},

    incident: {
      title: 'Record Complaint / Blotter',
      fields: [
        ['reporter', 'Reported by', 'text'],
        [
          'type',
          'Complaint type',
          'select:Noise Complaint,Dispute,Lost Item,Property Damage,Other'
        ],
        ['details', 'Details', 'textarea']
      ]
    },

    announcement: {
      title: 'Post Announcement',
      fields: [
        ['title', 'Announcement title', 'text'],
        ['date', 'Publish date', 'date'],
        ['body', 'Announcement details', 'textarea']
      ]
    },

    project: {
      title: 'Submit Barangay Project',
      fields: [
        ['title', 'Project title', 'text'],
        ['target_date', 'Target date', 'date'],
        ['description', 'Project description', 'textarea']
      ]
    }
  };

  const c = configs[type];

  return (
    <div
      className="modal-backdrop"
      onMouseDown={e =>
        e.target === e.currentTarget && close()
      }
    >
      <form
        className="modal"
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          await submit(form);
          setBusy(false);
        }}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">BARANGAY RECORDS</span>
            <h2>{c.title}</h2>
          </div>

          <button
            type="button"
            className="icon-btn"
            onClick={close}
          >
            <X size={19} />
          </button>
        </div>

        <div className="form-grid">
          {c.fields.map(([name, label, kind]) => (
            <label
              className={kind === 'textarea' ? 'full' : ''}
              key={name}
            >
              {label}

              {kind === 'textarea' ? (
                <textarea
                  required
                  rows="4"
                  value={form[name] || ''}
                  onChange={e =>
                    setForm({
                      ...form,
                      [name]: e.target.value
                    })
                  }
                />
              ) : kind.startsWith('select:') ? (
                <select
                  required
                  value={form[name] || ''}
                  onChange={e =>
                    setForm({
                      ...form,
                      [name]: e.target.value
                    })
                  }
                >
                  <option value="">Select...</option>

                  {kind.split(':')[1].split(',').map(v => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              ) : (
                <input
                  required
                  type={kind}
                  min={kind === 'number' ? 1 : undefined}
                  value={form[name] || ''}
                  onChange={e =>
                    setForm({
                      ...form,
                      [name]: e.target.value
                    })
                  }
                />
              )}
            </label>
          ))}
        </div>

        <div className="modal-actions">
          <button
            type="button"
            className="secondary-btn"
            onClick={close}
          >
            Cancel
          </button>

          <button
            className="primary-btn"
            disabled={busy}
          >
            {busy ? 'Saving...' : 'Save Record'}
          </button>
        </div>
      </form>
    </div>
  );
}

// ========================================
// RESIDENT CREDENTIALS (shown to the Secretary once)
// ========================================

function CredentialsModal({ info, close }) {
  const [copied, setCopied] = useState(false);

  const text =
    `Barangay San Isidro - Resident Account\n` +
    `Name: ${info.name}\n` +
    `Username: ${info.username}\n` +
    `Temporary password: ${info.password}\n` +
    `You must change this password the first time you sign in.`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const t = document.createElement('textarea');
      t.value = text;
      document.body.appendChild(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    setCopied(true);
  };

  const esc = v =>
    String(v).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));

  const print = () => {
    const w = window.open('', '_blank', 'width=520,height=640');
    if (!w) return alert('Allow pop-ups to print the credentials.');
    w.document.write(
      `<html><head><title>Resident Account</title></head>` +
      `<body style="font-family:Arial,sans-serif;padding:32px">` +
      `<h2 style="margin:0">Barangay San Isidro</h2>` +
      `<p style="margin:4px 0 24px;color:#555">Resident Portal Account</p>` +
      `<p><b>Name:</b> ${esc(info.name)}</p>` +
      `<p><b>Username:</b> <span style="font-family:monospace;font-size:18px">${esc(info.username)}</span></p>` +
      `<p><b>Temporary password:</b> <span style="font-family:monospace;font-size:18px">${esc(info.password)}</span></p>` +
      `<p style="margin-top:24px;color:#555">You will be asked to change this password the first time you sign in. Keep it private.</p>` +
      `</body></html>`
    );
    w.document.close();
    w.focus();
    w.print();
  };

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="modal-head">
          <div>
            <span className="eyebrow">RESIDENT ACCOUNT</span>
            <h2>{info.reset ? 'New Temporary Password' : 'Account Created'}</h2>
          </div>
        </div>

        <p className="muted">
          Give these credentials to <b>{info.name}</b>. The password is shown
          only now and cannot be viewed again.
        </p>

        <div className="form-grid">
          <label>
            Username
            <input readOnly value={info.username} />
          </label>

          <label>
            Temporary password
            <input readOnly value={info.password} style={{ fontFamily: 'monospace' }} />
          </label>
        </div>

        <div className="modal-actions">
          <button type="button" className="secondary-btn" onClick={copy}>
            <Copy size={16} /> {copied ? 'Copied!' : 'Copy'}
          </button>

          <button type="button" className="secondary-btn" onClick={print}>
            <Printer size={16} /> Print
          </button>

          <button type="button" className="primary-btn" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

// ========================================
// RESIDENT PORTAL
// ========================================

function ChangePassword({ auth, onAuth, logout }) {
  const [form, setForm] = useState({ current: '', next: '', confirm: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setError('');

    if (form.next !== form.confirm) {
      return setError('New passwords do not match.');
    }

    setBusy(true);

    try {
      const r = await api('/auth/change-password', auth.token, {
        method: 'POST',
        body: JSON.stringify({
          current_password: form.current,
          new_password: form.next
        })
      });

      onAuth(r);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const set = k => e => setForm({ ...form, [k]: e.target.value });

  return (
    <div className="login-page">
      <form className="login-card" onSubmit={submit}>
        <div className="brand-mark login-mark">
          <KeyRound size={22} />
        </div>

        <span className="eyebrow">BARANGAY SAN ISIDRO</span>
        <h1>Change Your Password</h1>
        <p>
          Welcome, {auth.user.name}. For your security, replace your temporary
          password before continuing.
        </p>

        {error && <div className="error-banner">{error}</div>}

        <label>
          Temporary password
          <input type="password" value={form.current} onChange={set('current')} required autoComplete="current-password" />
        </label>

        <label>
          New password
          <input type="password" value={form.next} onChange={set('next')} required minLength={8} autoComplete="new-password" />
        </label>

        <label>
          Confirm new password
          <input type="password" value={form.confirm} onChange={set('confirm')} required minLength={8} autoComplete="new-password" />
        </label>

        <button className="primary-btn login-submit" disabled={busy}>
          {busy ? 'Saving...' : 'Change Password'}
        </button>

        <small>
          At least 8 characters with a letter and a number.{' '}
          <a href="#" onClick={e => { e.preventDefault(); logout(); }}>Sign out</a>
        </small>
      </form>
    </div>
  );
}

function ResidentPortal({ auth, onAuth, logout }) {
  const token = auth.token;
  const [page, setPage] = useState('Announcement Dashboard');
  const [mobile, setMobile] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [announcements, setAnnouncements] = useState([]);
  const [requests, setRequests] = useState([]);
  const [types, setTypes] = useState([]);
  const [me, setMe] = useState(null);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ type: '', contact_number: '', purpose: '' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const needsPassword = auth.user.must_change_password;

  const load = async () => {
    setLoading(true);
    setError('');

    try {
      const [a, r, t, m] = await Promise.all([
        api('/announcements', token),
        api('/resident/requests', token),
        api('/resident/certificate-types', token),
        api('/resident/me', token)
      ]);

      setAnnouncements(a);
      setRequests(r);
      setTypes(t);
      setMe(m);
      setForm(f => ({ ...f, contact_number: f.contact_number || m.phone }));
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!needsPassword) load();
  }, [needsPassword]);

  if (needsPassword) {
    return <ChangePassword auth={auth} onAuth={onAuth} logout={logout} />;
  }

  const submit = async e => {
    e.preventDefault();
    setBusy(true);
    setNotice('');

    try {
      await api('/resident/requests', token, {
        method: 'POST',
        body: JSON.stringify(form)
      });

      setForm({ type: '', contact_number: me.phone, purpose: '' });
      setNotice('Your request was submitted. You can track it below.');
      const r = await api('/resident/requests', token);
      setRequests(r);
    } catch (err) {
      alert(err.message);
    } finally {
      setBusy(false);
    }
  };

  const nav = [
    ['Announcement Dashboard', Megaphone],
    ['Request Certificate', FileText]
  ];

  const open = requests.filter(r => ['Pending', 'Approved', 'Ready for Release'].includes(r.status)).length;

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobile ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">B</div>

          <div>
            <b>BARANGAY</b>
            <span>Management System</span>
          </div>

          <button className="close-mobile" onClick={() => setMobile(false)}>
            <X size={18} />
          </button>
        </div>

        <div className="side-label">RESIDENT PORTAL</div>

        <nav>
          {nav.map(([label, Icon]) => (
            <button
              key={label}
              className={page === label ? 'nav-item active' : 'nav-item'}
              onClick={() => {
                setPage(label);
                setMobile(false);
              }}
            >
              <Icon size={18} />
              <span>{label}</span>

              {label === 'Request Certificate' && open > 0 && <small>{open}</small>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="barangay-chip">
            <MapPin size={16} />

            <div>
              <b>Barangay San Isidro</b>
              <span>Resident account</span>
            </div>
          </div>

          <span className="version">Role-based portal • v2.0</span>
        </div>
      </aside>

      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}

      <main className="main">
        <header className="topbar">
          <button className="mobile-menu" onClick={() => setMobile(true)}>
            <Menu />
          </button>

          <div>
            <span className="eyebrow">BARANGAY SAN ISIDRO</span>
            <h1>{page}</h1>
          </div>

          <div className="top-actions">
            <div className="user">
              <div className="avatar">
                {auth.user.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()}
              </div>

              <div>
                <b>{auth.user.name}</b>
                <span>Resident</span>
              </div>
            </div>

            <button className="icon-btn" title="Log out" onClick={logout}>
              <LogOut size={18} />
            </button>
          </div>
        </header>

        <div className="content">
          {error && <div className="error-banner">{error}</div>}

          {loading ? (
            <section className="panel">
              <div className="empty">Loading records...</div>
            </section>
          ) : (
            <>
              {page === 'Announcement Dashboard' && (
                <>
                  <PageIntro
                    title="Announcements"
                    desc="Latest announcements from the barangay."
                  />

                  <div className="announcement-grid">
                    {announcements.map(a => (
                      <article className="announcement-card" key={a.id}>
                        <div className="announcement-icon">
                          <Megaphone size={20} />
                        </div>

                        <div className="announcement-date">
                          {a.date} · Posted by {a.posted_by || 'Barangay Office'}
                        </div>

                        <h3>{a.title}</h3>
                        <p>{a.body.length > 140 ? a.body.slice(0, 140) + '…' : a.body}</p>

                        <button className="small-icon" onClick={() => setSelected(a)}>
                          View Details
                        </button>
                      </article>
                    ))}
                  </div>

                  {!announcements.length && (
                    <Empty text="No announcements posted yet." />
                  )}
                </>
              )}

              {page === 'Request Certificate' && (
                <>
                  <PageIntro
                    title="Request Certificate"
                    desc="Apply for a barangay document and track your requests."
                  />

                  <section className="panel">
                    <form onSubmit={submit} style={{ padding: 20 }}>
                      {notice && <div className="status success" style={{ marginBottom: 14 }}>{notice}</div>}

                      <div className="form-grid">
                        <label>
                          Full name
                          <input readOnly value={me?.name || ''} />
                        </label>

                        <label>
                          Complete address
                          <input readOnly value={me?.address || ''} />
                        </label>

                        <label>
                          Age / Sex
                          <input readOnly value={me ? `${me.age} / ${me.sex}` : ''} />
                        </label>

                        <label>
                          Contact number
                          <input
                            required
                            type="tel"
                            value={form.contact_number}
                            onChange={e => setForm({ ...form, contact_number: e.target.value })}
                          />
                        </label>

                        <label className="full">
                          Certificate type
                          <select
                            required
                            value={form.type}
                            onChange={e => setForm({ ...form, type: e.target.value })}
                          >
                            <option value="">Select...</option>
                            {types.map(t => <option key={t}>{t}</option>)}
                          </select>
                        </label>

                        <label className="full">
                          Purpose
                          <textarea
                            required
                            rows="3"
                            maxLength={255}
                            placeholder="e.g. Employment, scholarship, school enrollment"
                            value={form.purpose}
                            onChange={e => setForm({ ...form, purpose: e.target.value })}
                          />
                        </label>
                      </div>

                      <div className="modal-actions">
                        <button className="primary-btn" disabled={busy}>
                          {busy ? 'Submitting...' : 'Submit Request'}
                        </button>
                      </div>
                    </form>
                  </section>

                  <section className="panel" style={{ marginTop: 18 }}>
                    <div className="panel-head">
                      <div>
                        <h3>My Requests</h3>
                        <p>History and current status</p>
                      </div>
                    </div>

                    {requests.length ? (
                      <DataTable
                        heads={['CERTIFICATE', 'PURPOSE', 'DATE', 'STATUS']}
                        rows={requests.map(r => (
                          <>
                            <td className="person">{r.type}</td>
                            <td>{r.purpose || '—'}</td>
                            <td>{r.date}</td>
                            <td><Status value={r.status} /></td>
                          </>
                        ))}
                      />
                    ) : (
                      <Empty text="You have not submitted any requests yet." />
                    )}
                  </section>
                </>
              )}
            </>
          )}

          <footer>
            © 2026 Barangay San Isidro • Resident Portal
            <span>Role-based access</span>
          </footer>
        </div>
      </main>

      {selected && (
        <div
          className="modal-backdrop"
          onMouseDown={e => e.target === e.currentTarget && setSelected(null)}
        >
          <div className="modal">
            <div className="modal-head">
              <div>
                <span className="eyebrow">
                  {selected.date} · Posted by {selected.posted_by || 'Barangay Office'}
                </span>
                <h2>{selected.title}</h2>
              </div>

              <button className="icon-btn" onClick={() => setSelected(null)}>
                <X size={19} />
              </button>
            </div>

            <p style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{selected.body}</p>

            <div className="modal-actions">
              <button className="primary-btn" onClick={() => setSelected(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
