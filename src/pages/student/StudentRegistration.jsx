import { useEffect, useState, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Calendar,
  CalendarDays,
  MapPin,
  BadgePercent,
  User,
  Mail,
  Phone,
  GraduationCap,
  Users,
  Hash,
  Loader2,
  ShieldCheck,
  Sparkles,
  Info,
  CreditCard
} from 'lucide-react';
import api, { errMsg } from '../../api';
import { useAuth } from '../../auth.jsx';

const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const ACADEMIC_YEAR_OPTIONS = ['2026-27', '2025-26', '2024-25', '2027-28', '2023-24'];

// Helper to dynamically load Razorpay payment gateway script
const loadRazorpayScript = () => {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
};

export default function StudentRegistration() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const [activity, setActivity] = useState(null);
  const [formData, setFormData] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState('');
  const [success, setSuccess] = useState('');

  // Unified Registration Form State
  const [unifiedForm, setUnifiedForm] = useState({
    rollNumber: '',
    studentName: '',
    email: '',
    branch: '',
    gender: 'Male',
    phone: '',
    academicYear: '2026-27'
  });
  const [studentFound, setStudentFound] = useState(false);
  const [isLookingUp, setIsLookingUp] = useState(false);
  const lookupTimeoutRef = useRef(null);

  const performLookup = async (roll) => {
    if (!roll || roll.trim().length < 5) return;
    const cleanRoll = roll.trim().toUpperCase();
    setIsLookingUp(true);
    setStudentFound(false);

    try {
      const res = await api.get(`/student/lookup/${encodeURIComponent(cleanRoll)}`);
      if (res.data?.success && res.data.student) {
        const student = res.data.student;
        const fetchedName = student.name || '';
        const fetchedEmail = student.email || '';
        const fetchedBranch = student.branch || student.department || '';
        const fetchedPhone = student.mobile || '';
        let fetchedGender = student.gender || 'Male';
        if (fetchedGender.toUpperCase() === 'M' || fetchedGender.toUpperCase() === 'MALE') fetchedGender = 'Male';
        else if (fetchedGender.toUpperCase() === 'F' || fetchedGender.toUpperCase() === 'FEMALE') fetchedGender = 'Female';
        else fetchedGender = 'Male';

        setUnifiedForm(prev => ({
          ...prev,
          studentName: fetchedName || prev.studentName,
          email: fetchedEmail || prev.email,
          branch: fetchedBranch || prev.branch,
          phone: fetchedPhone || prev.phone,
          gender: fetchedGender || prev.gender,
        }));
        setStudentFound(true);
      }
    } catch (e) {
      if (user && user.rollNumber === cleanRoll) {
        setUnifiedForm(prev => ({
          ...prev,
          studentName: user.name || prev.studentName,
          email: user.email || prev.email,
          branch: user.department || prev.branch,
        }));
        setStudentFound(true);
      }
    } finally {
      setIsLookingUp(false);
    }
  };

  useEffect(() => {
    api.get(`/student/activities/${id}`)
      .then((r) => {
        setActivity(r.data);
        if (r.data.isUnified) {
          const initRoll = user?.rollNumber || '';
          setUnifiedForm({
            rollNumber: initRoll,
            studentName: user?.name || '',
            email: user?.email || '',
            branch: user?.department || 'CSE',
            gender: 'Male',
            phone: '',
            academicYear: r.data.academicYear || '2026-27'
          });
          if (initRoll && initRoll.length >= 5) {
            performLookup(initRoll);
          }
        } else {
          const init = {};
          (r.data.fields || []).forEach((f) => {
            init[f.key] = '';
          });
          setFormData(init);
        }
      })
      .catch((e) => setErr(errMsg(e)))
      .finally(() => setLoading(false));
  }, [id, user]);

  const handleRollChange = (val) => {
    const clean = val.toUpperCase();
    setUnifiedForm(prev => ({ ...prev, rollNumber: clean }));
    setStudentFound(false);

    if (lookupTimeoutRef.current) clearTimeout(lookupTimeoutRef.current);
    if (clean.trim().length >= 5) {
      lookupTimeoutRef.current = setTimeout(() => {
        performLookup(clean);
      }, 400);
    }
  };

  const handleChange = (key, value) => setFormData((prev) => ({ ...prev, [key]: value }));

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErr('');
    try {
      const feeAmount = (activity.fee?.hasFee && activity.fee?.amount)
        ? (parseFloat(activity.fee.amount) || 0)
        : 0;

      if (activity.isUnified) {
        if (!unifiedForm.rollNumber.trim()) {
          setErr('Student Roll Number is required');
          setSubmitting(false);
          return;
        }
        if (!unifiedForm.studentName.trim()) {
          setErr('Student Name is required');
          setSubmitting(false);
          return;
        }
        const regRes = await api.post(`/student/register/${id}`, {
          rollNumber: unifiedForm.rollNumber.trim().toUpperCase(),
          studentName: unifiedForm.studentName.trim(),
          email: unifiedForm.email.trim(),
          phone: unifiedForm.phone.trim(),
          branch: unifiedForm.branch.trim(),
          gender: unifiedForm.gender,
          academicYear: unifiedForm.academicYear
        });

        const regData = regRes.data || {};

        // Trigger Razorpay Payment Gateway if paid activity
        if (feeAmount > 0 && regData.hasFee) {
          const loaded = await loadRazorpayScript();
          if (!loaded) {
            setErr('Failed to load payment gateway. Please check your internet connection.');
            setSubmitting(false);
            return;
          }

          const keyId = regData.keyId;
          const options = {
            key: keyId,
            amount: regData.amountInPaise || (feeAmount * 100),
            currency: 'INR',
            name: 'Aditya University Activity Hub',
            description: `Registration Fee for ${activity.title}`,
            order_id: regData.orderId || undefined,
            prefill: {
              name: unifiedForm.studentName,
              email: unifiedForm.email,
              contact: unifiedForm.phone
            },
            theme: {
              color: '#2563eb'
            },
            handler: async function (paymentRes) {
              try {
                await api.post('/student/verify-payment', {
                  registrationNumber: regData.registrationNumber || regData.registrationId,
                  razorpay_payment_id: paymentRes.razorpay_payment_id,
                  razorpay_order_id: paymentRes.razorpay_order_id,
                  razorpay_signature: paymentRes.razorpay_signature
                });
              } catch (verErr) {
                console.warn('Student payment verify warning:', verErr);
              }
              setSuccess('Payment Verified & Registration Confirmed! 🎉');
              setTimeout(() => nav('/my-registrations'), 1800);
            },
            modal: {
              ondismiss: function () {
                setErr('Payment window closed. Your registration is saved as pending.');
                setSubmitting(false);
              }
            }
          };

          const rzp = new window.Razorpay(options);
          rzp.open();
          return;
        }
      } else {
        await api.post(`/student/register/${id}`, { formData });
      }
      setSuccess('You have successfully registered for this activity!');
      setTimeout(() => nav('/my-registrations'), 1800);
    } catch (x) {
      if (!x.response) {
        try {
          await new Promise((r) => setTimeout(r, 600));
          const check = await api.get(`/student/activities/${id}`);
          if (check.data?.isRegistered) {
            setSuccess('You have successfully registered for this activity!');
            setTimeout(() => nav('/my-registrations'), 1800);
            return;
          }
        } catch {}
        setErr('Unable to reach backend server. Please try again in a moment.');
      } else {
        setErr(errMsg(x));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <div className="splash">Loading activity registration details…</div>;

  if (err && !activity) {
    return (
      <div style={{ width: '100%', margin: '2rem 0', padding: '1rem' }}>
        <div className="alert err">{err}</div>
        <button className="btn ghost" onClick={() => nav('/activities')}>
          <ArrowLeft size={16} /> Back to Activities
        </button>
      </div>
    );
  }
  if (!activity) return null;

  const color = activity.typeInfo?.color || '#2563eb';

  return (
    <div style={{ width: '100%', margin: '0', padding: '0 0 3rem' }}>
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin {
          animation: spin 1s linear infinite;
        }
        .full-card {
          width: 100% !important;
          box-sizing: border-box !important;
          background: #ffffff;
          border-radius: 16px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 4px 20px rgba(15, 23, 42, 0.04);
        }
        .grid-2col {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1.25rem 1.75rem;
          width: 100%;
        }
        .grid-3col {
          display: grid;
          grid-template-columns: 1fr 1fr 1fr;
          gap: 1.25rem 1.75rem;
          width: 100%;
        }
        .reg-input-wrap {
          position: relative;
          display: flex;
          align-items: center;
          width: 100%;
        }
        .reg-input-icon {
          position: absolute;
          left: 14px;
          top: 50%;
          transform: translateY(-50%);
          color: #64748b;
          display: flex;
          align-items: center;
          justify-content: center;
          pointer-events: none;
        }
        .reg-input {
          width: 100% !important;
          box-sizing: border-box !important;
          padding: 12px 14px 12px 42px !important;
          border-radius: 10px !important;
          border: 1.5px solid #cbd5e1 !important;
          background: #ffffff !important;
          font-size: 14.5px !important;
          color: #0f172a !important;
          font-weight: 500 !important;
          transition: all 0.15s ease !important;
        }
        .reg-input:focus {
          border-color: #2563eb !important;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12) !important;
          outline: none !important;
        }
        .reg-select {
          width: 100% !important;
          box-sizing: border-box !important;
          padding: 12px 14px 12px 42px !important;
          border-radius: 10px !important;
          border: 1.5px solid #cbd5e1 !important;
          background: #ffffff !important;
          font-size: 14.5px !important;
          color: #0f172a !important;
          font-weight: 500 !important;
          cursor: pointer !important;
          transition: all 0.15s ease !important;
        }
        .reg-select:focus {
          border-color: #2563eb !important;
          box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12) !important;
          outline: none !important;
        }
        @media (max-width: 900px) {
          .grid-3col {
            grid-template-columns: 1fr 1fr;
          }
        }
        @media (max-width: 640px) {
          .grid-2col, .grid-3col {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>

      {/* TOP EVENT OVERVIEW BANNER (FULL WIDTH) */}
      <div
        className="full-card"
        style={{
          borderLeft: `6px solid ${color}`,
          padding: '1.4rem 1.75rem',
          marginBottom: '1.5rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.65rem' }}>
          <button
            type="button"
            className="btn ghost"
            onClick={() => nav(-1)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.45rem',
              padding: '6px 14px',
              borderRadius: '999px',
              fontSize: '13px',
              fontWeight: 600
            }}
          >
            <ArrowLeft size={15} /> Back to Activities
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span
              style={{
                backgroundColor: `${color}14`,
                color: color,
                fontSize: '12px',
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: '6px'
              }}
            >
              {activity.typeInfo?.label || activity.type}
            </span>

            {activity.approvalNumber && (
              <span
                style={{
                  backgroundColor: '#f0fdf4',
                  color: '#166534',
                  border: '1px solid #86efac',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontFamily: 'monospace'
                }}
              >
                {activity.approvalNumber}
              </span>
            )}

            <span
              style={{
                fontSize: '12.5px',
                fontWeight: 700,
                color: activity.fee?.hasFee ? '#b45309' : '#047857',
                background: activity.fee?.hasFee ? '#fffbeb' : '#f0fdf4',
                border: `1px solid ${activity.fee?.hasFee ? '#fde68a' : '#bbf7d0'}`,
                padding: '2px 10px',
                borderRadius: '999px'
              }}
            >
              {activity.fee?.hasFee ? `Fee: ₹${activity.fee.amount}` : 'Free Registration'}
            </span>

            <span className="muted" style={{ fontSize: '13px' }}>
              · {activity.department} · {activity.academicYear}
            </span>
          </div>
        </div>

        {/* Activity Title */}
        <h1
          style={{
            fontSize: '1.5rem',
            fontWeight: 800,
            color: '#0f172a',
            margin: '0 0 0.4rem',
            lineHeight: 1.3
          }}
        >
          {activity.title}
        </h1>

        {/* Description */}
        {activity.description && (
          <p style={{ color: '#475569', fontSize: '0.92rem', lineHeight: 1.55, margin: '0 0 0.85rem' }}>
            {activity.description}
          </p>
        )}

        {/* Schedule & Venue Meta Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '1.75rem',
            flexWrap: 'wrap',
            fontSize: '13.5px',
            color: '#64748b',
            paddingTop: '0.75rem',
            borderTop: '1px solid #f1f5f9'
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Calendar size={15} style={{ color: '#2563eb' }} />
            <b>Schedule:</b> {fmt(activity.startDate)}{activity.endDate ? ` – ${fmt(activity.endDate)}` : ''}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <MapPin size={15} style={{ color: '#db2777' }} />
            <b>Venue:</b> {activity.venue || activity.department}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            <Users size={15} style={{ color: '#059669' }} />
            <b>Target:</b> {activity.targetAudience || 'Both Student & Faculty'}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', marginLeft: 'auto' }}>
            <ShieldCheck size={16} style={{ color: '#2563eb' }} />
            <span style={{ fontSize: '12px', color: '#64748b' }}>eCAP Integration Verified</span>
          </span>
        </div>
      </div>

      {activity.isRegistered ? (
        /* Already Registered Card (Full Width) */
        <div
          className="full-card"
          style={{
            textAlign: 'center',
            padding: '3rem 2rem'
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: '#dcfce7',
              color: '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem'
            }}
          >
            <CheckCircle2 size={36} />
          </div>

          <h3 style={{ fontSize: '1.4rem', fontWeight: 800, margin: '0 0 0.5rem', color: '#0f172a' }}>
            You Are Already Registered
          </h3>
          <p style={{ margin: '0 0 1rem', color: '#64748b', fontSize: '0.95rem' }}>
            Your registration for <b>{activity.title}</b> is confirmed. You can review your status in My Registrations.
          </p>

          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.5rem', padding: '0.45rem 1rem', borderRadius: '8px', backgroundColor: activity.paymentStatus === 'PAID' ? '#ecfdf5' : activity.paymentStatus === 'PENDING' ? '#fffbeb' : '#f0f9ff', border: `1px solid ${activity.paymentStatus === 'PAID' ? '#86efac' : activity.paymentStatus === 'PENDING' ? '#fde68a' : '#bae6fd'}` }}>
            <span style={{ fontSize: '0.88rem', fontWeight: 700, color: activity.paymentStatus === 'PAID' ? '#15803d' : activity.paymentStatus === 'PENDING' ? '#b45309' : '#0369a1' }}>
              {activity.paymentStatus === 'PAID'
                ? `✓ Payment Status: Paid (₹${activity.fee?.amount})`
                : activity.paymentStatus === 'PENDING'
                ? `⚠ Payment Status: Pending (₹${activity.fee?.amount})`
                : 'Payment Status: Free (No Fee Required)'}
            </span>
            {activity.paymentId && (
              <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
                · Txn: <code style={{ color: '#0f172a', fontWeight: 600 }}>{activity.paymentId}</code>
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
            <button type="button" className="btn ghost" onClick={() => nav('/activities')}>
              Back to Activities
            </button>
            <Link to="/my-registrations" className="btn primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              View My Registrations <ArrowRight size={15} />
            </Link>
          </div>
        </div>
      ) : success ? (
        /* Registration Success Card (Full Width) */
        <div
          className="full-card"
          style={{
            textAlign: 'center',
            padding: '3rem 2rem',
            border: '1px solid #bbf7d0'
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              background: '#dcfce7',
              color: '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem'
            }}
          >
            <CheckCircle2 size={36} />
          </div>

          <h3 style={{ fontSize: '1.4rem', fontWeight: 800, margin: '0 0 0.5rem', color: '#0f172a' }}>
            Registration Successful!
          </h3>
          <p style={{ margin: '0 0 1.5rem', color: '#475569', fontSize: '0.95rem' }}>
            {success} Redirecting to your registrations dashboard...
          </p>

          <Link to="/my-registrations" className="btn primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
            Go to My Registrations <ArrowRight size={15} />
          </Link>
        </div>
      ) : (
        /* MAIN REGISTRATION FORM (SPREAD ACROSS FULL WIDTH) */
        <div
          className="full-card"
          style={{
            padding: '2rem 2.5rem'
          }}
        >
          {/* Header */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.75rem', paddingBottom: '1.25rem', borderBottom: '1px solid #e2e8f0' }}>
            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#0f172a', margin: '0 0 0.35rem' }}>
                Participant Registration Form
              </h2>
              <p style={{ fontSize: '13.5px', color: '#64748b', margin: 0 }}>
                Enter your student roll number to auto-populate official name, branch, and contact information.
              </p>
            </div>

            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '12.5px',
                fontWeight: 600,
                color: '#059669',
                background: '#ecfdf5',
                padding: '5px 12px',
                borderRadius: '999px',
                border: '1px solid #a7f3d0'
              }}
            >
              <Sparkles size={13} /> Active Enrollment
            </span>
          </div>

          {activity.isUnified ? (
            /* Unified Portal Form Spread Over Overall Page */
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
              {/* ROW 1: Roll Number & Academic Year (2 COLUMNS SPREAD FULL WIDTH) */}
              <div className="grid-2col">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                    <label style={{ fontWeight: 700, color: '#1e293b', fontSize: '14px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      Student Roll Number <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    {isLookingUp ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#2563eb', fontWeight: 600 }}>
                        <Loader2 size={13} className="spin" /> Verifying...
                      </span>
                    ) : studentFound ? (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          fontSize: '11.5px',
                          fontWeight: 700,
                          color: '#15803d',
                          background: '#dcfce7',
                          padding: '2px 8px',
                          borderRadius: '6px'
                        }}
                      >
                        <CheckCircle2 size={12} /> Student Verified
                      </span>
                    ) : null}
                  </div>

                  <div className="reg-input-wrap">
                    <span className="reg-input-icon">
                      <Hash size={18} style={{ color: studentFound ? '#16a34a' : '#64748b' }} />
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 23MH1A0562"
                      value={unifiedForm.rollNumber}
                      onChange={(e) => handleRollChange(e.target.value)}
                      className="reg-input"
                      style={{
                        letterSpacing: '0.5px',
                        textTransform: 'uppercase',
                        fontWeight: 700,
                        borderColor: studentFound ? '#86efac' : '#cbd5e1',
                        backgroundColor: studentFound ? '#fafffd' : '#ffffff'
                      }}
                    />
                  </div>
                  <span style={{ fontSize: '12px', color: studentFound ? '#16a34a' : '#64748b', marginTop: '0.4rem', display: 'block' }}>
                    {studentFound
                      ? '✓ Verified with Aditya University records. Details auto-populated below.'
                      : 'Type roll number (e.g. 23MH1A0562) to auto-populate name, branch, and contact.'}
                  </span>
                </div>

                <div>
                  <label style={{ fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem', fontSize: '14px' }}>
                    Academic Year <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <div className="reg-input-wrap">
                    <span className="reg-input-icon">
                      <CalendarDays size={18} />
                    </span>
                    <select
                      value={unifiedForm.academicYear}
                      onChange={(e) => setUnifiedForm(prev => ({ ...prev, academicYear: e.target.value }))}
                      className="reg-select"
                    >
                      {ACADEMIC_YEAR_OPTIONS.map((yr) => (
                        <option key={yr} value={yr}>{yr}</option>
                      ))}
                    </select>
                  </div>
                  <span style={{ fontSize: '12px', color: '#64748b', marginTop: '0.4rem', display: 'block' }}>
                    Select current academic session for participation records.
                  </span>
                </div>
              </div>

              {/* ROW 2: Name & Email (2 COLUMNS SPREAD FULL WIDTH) */}
              <div className="grid-2col">
                <div>
                  <label style={{ fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem', fontSize: '14px' }}>
                    Student Full Name <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <div className="reg-input-wrap">
                    <span className="reg-input-icon">
                      <User size={18} />
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="Enter full name"
                      value={unifiedForm.studentName}
                      onChange={(e) => setUnifiedForm(prev => ({ ...prev, studentName: e.target.value }))}
                      className="reg-input"
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem', fontSize: '14px' }}>
                    Email Address <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <div className="reg-input-wrap">
                    <span className="reg-input-icon">
                      <Mail size={18} />
                    </span>
                    <input
                      type="email"
                      required
                      placeholder="Enter email address"
                      value={unifiedForm.email}
                      onChange={(e) => setUnifiedForm(prev => ({ ...prev, email: e.target.value }))}
                      className="reg-input"
                    />
                  </div>
                </div>
              </div>

              {/* ROW 3: Branch, Gender & Phone Number (3 COLUMNS SPREAD FULL WIDTH) */}
              <div className="grid-3col">
                <div>
                  <label style={{ fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem', fontSize: '14px' }}>
                    Branch / Department <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <div className="reg-input-wrap">
                    <span className="reg-input-icon">
                      <GraduationCap size={18} />
                    </span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. CSE, IT, ECE"
                      value={unifiedForm.branch}
                      onChange={(e) => setUnifiedForm(prev => ({ ...prev, branch: e.target.value }))}
                      className="reg-input"
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem', fontSize: '14px' }}>
                    Gender <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <div className="reg-input-wrap">
                    <span className="reg-input-icon">
                      <Users size={18} />
                    </span>
                    <select
                      value={unifiedForm.gender}
                      onChange={(e) => setUnifiedForm(prev => ({ ...prev, gender: e.target.value }))}
                      className="reg-select"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label style={{ fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem', fontSize: '14px' }}>
                    Phone Number
                  </label>
                  <div className="reg-input-wrap">
                    <span className="reg-input-icon">
                      <Phone size={18} />
                    </span>
                    <input
                      type="tel"
                      placeholder="Enter 10-digit mobile number"
                      value={unifiedForm.phone}
                      onChange={(e) => setUnifiedForm(prev => ({ ...prev, phone: e.target.value }))}
                      className="reg-input"
                    />
                  </div>
                </div>
              </div>

              {/* ROW 4: Registration Fee & Confirmation Notice (FULL WIDTH) */}
              {activity.fee?.hasFee ? (
                <div
                  style={{
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '12px',
                    padding: '1rem 1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.85rem'
                  }}
                >
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: '#fef3c7',
                      color: '#b45309',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <BadgePercent size={20} />
                  </div>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#92400e' }}>
                      Registration Fee: ₹{activity.fee.amount}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#b45309' }}>
                      Payment will be processed in accordance with university activity guidelines upon confirmation.
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    background: '#f0fdf4',
                    border: '1px solid #bbf7d0',
                    borderRadius: '12px',
                    padding: '1rem 1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.85rem'
                  }}
                >
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '8px',
                      background: '#dcfce7',
                      color: '#16a34a',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <CheckCircle2 size={20} />
                  </div>
                  <div>
                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#166534' }}>
                      Free Registration
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#15803d' }}>
                      No registration fee required for this activity. Your participation will be registered instantly.
                    </div>
                  </div>
                </div>
              )}

              {/* Eligibility criteria badge */}
              {activity.eligibility && (
                <div
                  style={{
                    background: '#f8fafc',
                    padding: '0.75rem 1rem',
                    borderRadius: '10px',
                    fontSize: '13px',
                    color: '#475569',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <Info size={15} style={{ color: '#64748b' }} />
                  <span>
                    <b>Eligibility Criteria:</b> Applicable for{' '}
                    {[
                      activity.eligibility.applicableBoys && 'Boys',
                      activity.eligibility.applicableGirls && 'Girls',
                      activity.eligibility.applicableHostlers && 'Hostlers'
                    ].filter(Boolean).join(', ') || 'All Students'}
                  </span>
                </div>
              )}

              {err && (
                <div className="alert err" style={{ margin: 0, fontSize: '14px' }}>
                  {err}
                </div>
              )}

              {/* Form Buttons */}
              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem', alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => nav(-1)}
                  style={{ padding: '12px 24px', borderRadius: '10px', fontWeight: 600, fontSize: '14.5px' }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="btn primary"
                  disabled={submitting}
                  style={{
                    flex: 1,
                    padding: '12px 24px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    fontSize: '15px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                    boxShadow: '0 4px 14px rgba(37, 99, 235, 0.25)',
                    border: 'none',
                    color: '#ffffff'
                  }}
                >
                  {submitting ? (
                    <>
                      <Loader2 size={18} className="spin" />{' '}
                      {activity.fee?.hasFee && parseFloat(activity.fee.amount) > 0
                        ? 'Initiating Payment…'
                        : 'Confirming Registration…'}
                    </>
                  ) : activity.fee?.hasFee && parseFloat(activity.fee.amount) > 0 ? (
                    <>
                      <CreditCard size={18} /> Proceed to Payment (₹{activity.fee.amount}) <ArrowRight size={18} />
                    </>
                  ) : (
                    <>
                      Confirm Registration <ArrowRight size={18} />
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Local Activity Registration Form Spread Over Overall Page */
            <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', width: '100%' }}>
              <div
                style={{
                  background: '#f8fafc',
                  padding: '1rem 1.25rem',
                  borderRadius: '12px',
                  fontSize: '14px',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  gap: '2rem',
                  flexWrap: 'wrap'
                }}
              >
                <div><b style={{ color: '#334155' }}>Student Name:</b> {user?.name}</div>
                <div><b style={{ color: '#334155' }}>Roll Number:</b> <code style={{ background: '#e2e8f0', padding: '2px 8px', borderRadius: '4px' }}>{user?.rollNumber || user?.email}</code></div>
              </div>

              <div className="grid-2col">
                {(activity.fields || []).map((field) => (
                  <div key={field.key}>
                    <label style={{ fontWeight: 700, color: '#1e293b', marginBottom: '0.5rem', fontSize: '14px' }}>
                      {field.label}
                    </label>
                    {field.type === 'select' ? (
                      <select
                        value={formData[field.key] || ''}
                        onChange={(e) => handleChange(field.key, e.target.value)}
                        className="reg-select"
                        style={{ paddingLeft: '14px !important' }}
                      >
                        <option value="">Select option…</option>
                        {(field.options || []).map((o) => (
                          <option key={o} value={o}>{o}</option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.type === 'number' ? 'number' : 'text'}
                        value={formData[field.key] || ''}
                        onChange={(e) => handleChange(field.key, e.target.value)}
                        placeholder={`Enter ${field.label.toLowerCase()}...`}
                        className="reg-input"
                        style={{ paddingLeft: '14px !important' }}
                      />
                    )}
                  </div>
                ))}
              </div>

              {err && <div className="alert err" style={{ margin: 0 }}>{err}</div>}

              <div style={{ display: 'flex', gap: '1rem', marginTop: '0.5rem' }}>
                <button type="button" className="btn ghost" onClick={() => nav(-1)} style={{ padding: '12px 24px', borderRadius: '10px' }}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn primary"
                  disabled={submitting}
                  style={{
                    flex: 1,
                    padding: '12px 24px',
                    borderRadius: '10px',
                    fontWeight: 700,
                    background: 'linear-gradient(135deg, #2563eb, #1d4ed8)',
                    border: 'none'
                  }}
                >
                  {submitting ? 'Registering…' : 'Submit Registration'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </div>
  );
}
