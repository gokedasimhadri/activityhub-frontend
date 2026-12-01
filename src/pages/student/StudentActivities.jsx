import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  MapPin,
  CheckCircle2,
  ArrowRight,
  Search,
  Clock,
  AlertCircle,
  Users,
  CreditCard,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import api, { errMsg } from '../../api';

const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export default function StudentActivities() {
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [query, setQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('All');
  const [expandedIds, setExpandedIds] = useState(new Set());

  const toggleExpanded = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  useEffect(() => {
    api.get('/student/activities')
      .then((r) => setActivities(r.data))
      .catch((e) => setErr(errMsg(e)))
      .finally(() => setLoading(false));
  }, []);

  const departments = ['All', ...new Set(activities.map((a) => a.department).filter(Boolean))];

  const filtered = activities.filter((a) => {
    const matchesQuery = !query.trim() ||
      a.title.toLowerCase().includes(query.toLowerCase()) ||
      (a.description || '').toLowerCase().includes(query.toLowerCase()) ||
      (a.activityType || '').toLowerCase().includes(query.toLowerCase());
    const matchesDept = selectedDept === 'All' || a.department === selectedDept;
    return matchesQuery && matchesDept;
  });

  if (loading) return <div className="splash">Loading available activities…</div>;
  if (err) return <div className="alert err">{err}</div>;

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '1.5rem 1rem' }}>
      <header style={{ marginBottom: '1.75rem' }}>
        <h1 style={{ fontSize: '1.8rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
          Available Activities
        </h1>
        <p className="muted" style={{ margin: '0.4rem 0 0', fontSize: '0.95rem' }}>
          Explore workshops, technical visits, guest lectures, and competitions open for student participation.
        </p>
      </header>

      {/* Filter Toolbar */}
      <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginBottom: '1.5rem', alignItems: 'center' }}>
        <div style={{ flex: 1, minWidth: '240px', position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Search activities by title, keyword, or type..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: '100%', paddingLeft: '2.4rem' }}
          />
        </div>

        <select
          value={selectedDept}
          onChange={(e) => setSelectedDept(e.target.value)}
          style={{ minWidth: '150px' }}
        >
          {departments.map((d) => (
            <option key={d} value={d}>
              {d === 'All' ? 'All Departments' : d}
            </option>
          ))}
        </select>
      </div>

      {filtered.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3rem 1.5rem' }}>
          <p className="muted" style={{ fontSize: '1.1rem', margin: 0 }}>
            {activities.length === 0
              ? 'No activities are currently published or open for registration.'
              : 'No activities match your search filters.'}
          </p>
        </div>
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))',
            gap: '1.5rem',
            alignItems: 'stretch',
          }}
        >
          {filtered.map((a) => {
            const isExpanded = expandedIds.has(a._id);
            const hasFee = a.fee && a.fee.hasFee;
            const feeAmount = hasFee ? a.fee.amount : 0;

            return (
              <div
                key={a._id}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '16px',
                  border: '1px solid #e2e8f0',
                  borderTop: a.isRegistered
                    ? (a.paymentStatus === 'PENDING' ? '5px solid #d97706' : '5px solid #16a34a')
                    : '5px solid #0a224e',
                  boxShadow: a.isRegistered
                    ? '0 4px 16px rgba(22, 163, 74, 0.08)'
                    : '0 4px 16px rgba(15, 23, 42, 0.05)',
                  padding: '1.5rem',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'all 0.2s ease-in-out',
                }}
              >
                {/* Top Row: Status Pill (Left) & Approval ID Pill (Right) */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.5rem', marginBottom: '0.85rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {a.isRegistered ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          padding: '0.25rem 0.6rem',
                          borderRadius: '6px',
                          backgroundColor: a.paymentStatus === 'PENDING' ? '#fef3c7' : '#ecfdf5',
                          color: a.paymentStatus === 'PENDING' ? '#b45309' : '#15803d',
                          border: `1px solid ${a.paymentStatus === 'PENDING' ? '#fde68a' : '#86efac'}`,
                          fontWeight: 700,
                          fontSize: '0.78rem',
                        }}
                      >
                        {a.paymentStatus === 'PENDING' ? (
                          <>
                            <AlertCircle size={13} style={{ color: '#b45309' }} /> Pending Payment
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={13} style={{ color: '#16a34a' }} /> Registered ✓
                          </>
                        )}
                      </span>
                    ) : (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                          padding: '0.25rem 0.6rem',
                          borderRadius: '6px',
                          backgroundColor: '#f8fafc',
                          color: '#475569',
                          border: '1px solid #e2e8f0',
                          fontWeight: 600,
                          fontSize: '0.78rem',
                        }}
                      >
                        <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                        Open
                      </span>
                    )}

                    {a.department && (
                      <span
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 600,
                          color: '#475569',
                          backgroundColor: '#f1f5f9',
                          padding: '0.25rem 0.55rem',
                          borderRadius: '5px',
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        {a.department}
                      </span>
                    )}
                  </div>

                  {a.approvalNumber && (
                    <span
                      title="Approval Reference Number"
                      style={{
                        padding: '0.25rem 0.6rem',
                        borderRadius: '6px',
                        backgroundColor: '#f8fafc',
                        color: '#475569',
                        border: '1px solid #e2e8f0',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        fontSize: '0.75rem',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {a.approvalNumber}
                    </span>
                  )}
                </div>

                {/* Activity Title (Prominent) */}
                <h3
                  style={{
                    fontSize: '1.18rem',
                    fontWeight: 700,
                    color: '#0f172a',
                    lineHeight: 1.38,
                    letterSpacing: '-0.01em',
                    minHeight: '3.2rem',
                    margin: '0 0 1rem',
                  }}
                >
                  {a.title}
                </h3>

                {/* Single Compact Meta Row: Target Audience • Date • Fee */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '0.5rem',
                    padding: '0.85rem 0.75rem',
                    borderRadius: '10px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #f1f5f9',
                    marginBottom: '1rem',
                    textAlign: 'center',
                  }}
                >
                  {/* Audience */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#64748b' }}>
                      <Users size={14} style={{ color: '#4f46e5' }} />
                      <span style={{ fontSize: '0.72rem', fontWeight: 600 }}>Audience</span>
                    </div>
                    <span
                      style={{
                        fontSize: '0.8rem',
                        color: '#1e293b',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        maxWidth: '100%',
                      }}
                      title={a.targetAudience}
                    >
                      {a.targetAudience || 'Students'}
                    </span>
                  </div>

                  {/* Date */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem', borderLeft: '1px solid #e2e8f0', borderRight: '1px solid #e2e8f0', padding: '0 0.35rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#64748b' }}>
                      <Calendar size={14} style={{ color: '#0284c7' }} />
                      <span style={{ fontSize: '0.72rem', fontWeight: 600 }}>Date</span>
                    </div>
                    <span style={{ fontSize: '0.8rem', color: '#1e293b', fontWeight: 700, whiteSpace: 'nowrap' }}>
                      {fmt(a.startDate)}
                    </span>
                  </div>

                  {/* Fee */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.25rem' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#64748b' }}>
                      <CreditCard size={14} style={{ color: hasFee ? '#b45309' : '#16a34a' }} />
                      <span style={{ fontSize: '0.72rem', fontWeight: 600 }}>Fee</span>
                    </div>
                    <span style={{ fontSize: '0.8rem', fontWeight: 700, color: hasFee ? '#b45309' : '#16a34a', whiteSpace: 'nowrap' }}>
                      {hasFee ? `₹${feeAmount}` : 'Free'}
                    </span>
                  </div>
                </div>

                {/* Compact Registration Confirmation Section (For Registered Activities) */}
                {a.isRegistered && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      flexWrap: 'wrap',
                      gap: '0.5rem',
                      padding: '0.65rem 0.85rem',
                      borderRadius: '8px',
                      backgroundColor: a.paymentStatus === 'PENDING' ? '#fffbeb' : '#f0fdf4',
                      border: `1px solid ${a.paymentStatus === 'PENDING' ? '#fde68a' : '#bbf7d0'}`,
                      marginBottom: '1rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <CheckCircle2 size={15} style={{ color: a.paymentStatus === 'PENDING' ? '#d97706' : '#16a34a' }} />
                      <span style={{ fontWeight: 700, fontSize: '0.76rem', color: a.paymentStatus === 'PENDING' ? '#92400e' : '#15803d' }}>
                        Reg ID:
                      </span>
                      <span
                        style={{
                          fontFamily: 'monospace',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          color: '#0f172a',
                          backgroundColor: '#ffffff',
                          padding: '0.15rem 0.5rem',
                          borderRadius: '4px',
                          border: '1px solid #e2e8f0',
                        }}
                      >
                        {a.registrationId || 'CONFIRMED'}
                      </span>
                    </div>

                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        backgroundColor: a.paymentStatus === 'PAID' ? '#dcfce7' : a.paymentStatus === 'PENDING' ? '#fef3c7' : '#e0f2fe',
                        color: a.paymentStatus === 'PAID' ? '#15803d' : a.paymentStatus === 'PENDING' ? '#b45309' : '#0369a1',
                        border: `1px solid ${a.paymentStatus === 'PAID' ? '#86efac' : a.paymentStatus === 'PENDING' ? '#fde68a' : '#bae6fd'}`,
                      }}
                    >
                      {a.paymentStatus === 'PAID' ? `Paid (₹${feeAmount})` : a.paymentStatus === 'PENDING' ? `Due: ₹${feeAmount}` : 'Free'}
                    </span>
                  </div>
                )}

                {/* Bottom Action Row: View Details Toggle & Register Button */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingTop: '0.85rem',
                    marginTop: 'auto',
                    borderTop: '1px solid #f1f5f9',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleExpanded(a._id)}
                    style={{
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                      color: '#475569',
                      fontWeight: 600,
                      fontSize: '0.8rem',
                      padding: '4px 6px',
                      borderRadius: '6px',
                    }}
                  >
                    {isExpanded ? (
                      <>
                        View Less <ChevronUp size={15} />
                      </>
                    ) : (
                      <>
                        View Details <ChevronDown size={15} />
                      </>
                    )}
                  </button>

                  {!a.isRegistered ? (
                    <Link
                      to={`/activities/${a._id}/register`}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        backgroundColor: '#0a224e',
                        color: '#ffffff',
                        padding: '0.55rem 1.3rem',
                        borderRadius: '8px',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        textDecoration: 'none',
                        boxShadow: '0 2px 6px rgba(10, 34, 78, 0.16)',
                      }}
                    >
                      Register Now <ArrowRight size={14} />
                    </Link>
                  ) : a.paymentStatus === 'PENDING' ? (
                    <Link
                      to="/student/my-payments"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        backgroundColor: '#d97706',
                        color: '#ffffff',
                        padding: '0.5rem 1.15rem',
                        borderRadius: '8px',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                        textDecoration: 'none',
                      }}
                    >
                      Pay ₹{feeAmount}
                    </Link>
                  ) : (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        color: '#15803d',
                        fontWeight: 700,
                        fontSize: '0.8rem',
                      }}
                    >
                      <CheckCircle2 size={15} /> Enrolled
                    </span>
                  )}
                </div>

                {/* Expandable Activity Details Section */}
                {isExpanded && (
                  <div
                    style={{
                      marginTop: '1rem',
                      paddingTop: '1rem',
                      borderTop: '1px dashed #e2e8f0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.85rem',
                    }}
                  >
                    {a.description && (
                      <div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                          Description
                        </span>
                        <p style={{ color: '#334155', marginTop: '0.25rem', fontSize: '0.84rem', lineHeight: 1.45 }}>
                          {a.description}
                        </p>
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.75rem' }}>
                      {a.department && (
                        <div>
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', display: 'block' }}>
                            Department
                          </span>
                          <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.82rem' }}>
                            {a.department}
                          </span>
                        </div>
                      )}

                      <div>
                        <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', display: 'block' }}>
                          Venue
                        </span>
                        <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.82rem' }}>
                          {a.venue || `${a.department} Department`}
                        </span>
                      </div>

                      {a.academicYear && (
                        <div>
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', display: 'block' }}>
                            Academic Year
                          </span>
                          <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.82rem' }}>
                            AY {a.academicYear}
                          </span>
                        </div>
                      )}

                      {a.registrationCount > 0 && (
                        <div>
                          <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#64748b', display: 'block' }}>
                            Registrations
                          </span>
                          <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '0.82rem' }}>
                            {a.registrationCount} student{a.registrationCount === 1 ? '' : 's'} registered
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
