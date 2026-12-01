import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  FileText,
  CreditCard,
  AlertCircle,
  Clock,
  ArrowRight,
  Search,
  RefreshCw,
  Eye,
  X,
  Copy,
  Check,
  Receipt,
  Sparkles,
  User,
  Building,
  Mail,
  Phone,
  Tag
} from 'lucide-react';
import api, { errMsg } from '../../api';

const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fmtTime = (d) => (d ? new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');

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

export default function StudentMyRegistrations() {
  const [regs, setRegs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL'); // ALL, CONFIRMED, PAID, PENDING, FREE
  const [selectedInfo, setSelectedInfo] = useState(null);
  const [payingId, setPayingId] = useState(null);
  const [payFeedback, setPayFeedback] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Pagination
  const [page, setPage] = useState(0);
  const pageSize = 10;

  const fetchRegistrations = async () => {
    setLoading(true);
    setErr('');
    try {
      const res = await api.get('/student/my-registrations');
      setRegs(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRegistrations();
  }, []);

  // Copy helper
  const handleCopy = (text) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Direct Pay Now handler using Razorpay gateway
  const handlePayNow = async (r) => {
    const regId = r.registrationNumber || r.registrationId || r._id;
    setPayingId(regId);
    setPayFeedback(null);

    try {
      const res = await api.post('/student/initiate-payment', {
        registrationNumber: regId,
        activityId: r.activity?._id || r.activityId
      });
      const payData = res.data || {};

      if (payData.alreadyPaid) {
        setPayFeedback({ type: 'success', message: 'This registration is already confirmed and paid!' });
        await fetchRegistrations();
        setPayingId(null);
        return;
      }

      if (!payData.orderId && !payData.amountInPaise) {
        throw new Error(payData.message || 'Unable to retrieve payment order details');
      }

      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded) {
        throw new Error('Could not load Razorpay payment gateway. Please check your internet connection.');
      }

      const keyId = payData.keyId;
      const rzpOptions = {
        key: keyId,
        amount: payData.amountInPaise,
        currency: 'INR',
        name: 'Aditya University',
        description: `Fee: ${payData.activityTitle || r.activity?.title || 'Activity'}`,
        order_id: payData.orderId,
        prefill: {
          name: payData.studentName || r.formData?.studentName || '',
          email: payData.email || r.formData?.email || '',
          contact: payData.phone || r.formData?.phone || ''
        },
        notes: {
          registrationNumber: payData.registrationNumber || regId,
          rollNumber: payData.rollNumber || r.formData?.rollNumber || ''
        },
        theme: {
          color: '#2563eb'
        },
        handler: async function (paymentRes) {
          try {
            await api.post('/student/verify-payment', {
              registrationNumber: payData.registrationNumber || regId,
              razorpay_payment_id: paymentRes.razorpay_payment_id,
              razorpay_order_id: paymentRes.razorpay_order_id,
              razorpay_signature: paymentRes.razorpay_signature
            });
            setPayFeedback({
              type: 'success',
              message: `Payment of ₹${payData.amount || r.feeAmount} verified successfully! Your seat is confirmed. 🎉`
            });
            if (selectedInfo) setSelectedInfo(null);
            await fetchRegistrations();
          } catch (verErr) {
            console.error('Payment verification error:', verErr);
            setPayFeedback({
              type: 'err',
              message: 'Payment received but verification encountered an issue. Refreshing status…'
            });
            await fetchRegistrations();
          } finally {
            setPayingId(null);
          }
        },
        modal: {
          ondismiss: function () {
            setPayingId(null);
          }
        }
      };

      const rzp = new window.Razorpay(rzpOptions);
      rzp.on('payment.failed', function (failRes) {
        console.warn('Razorpay payment failed:', failRes);
        setPayFeedback({
          type: 'err',
          message: failRes.error?.description || 'Payment was cancelled or failed. Please try again.'
        });
        setPayingId(null);
      });
      rzp.open();
    } catch (err) {
      console.error('Pay Now error:', err);
      setPayFeedback({
        type: 'err',
        message: err.response?.data?.message || err.message || 'Payment initiation failed. Please try again.'
      });
      setPayingId(null);
    }
  };

  // KPI Statistics
  const stats = useMemo(() => {
    const total = regs.length;
    let confirmed = 0;
    let paid = 0;
    let pending = 0;
    let free = 0;

    regs.forEach((r) => {
      const pStatus = String(r.paymentStatus || '').toUpperCase();
      const fee = r.feeAmount || r.activity?.feeAmount || r.payment?.amount || 0;
      const isPaid = r.isPaid || pStatus === 'PAID';

      if (isPaid) {
        confirmed += 1;
        paid += 1;
      } else if (fee === 0 || pStatus === 'FREE') {
        confirmed += 1;
        free += 1;
      } else if (pStatus === 'PENDING' || fee > 0) {
        pending += 1;
      }
    });

    return { total, confirmed, paid, pending, free };
  }, [regs]);

  // Filtered registrations
  const filteredRegs = useMemo(() => {
    return regs.filter((r) => {
      const a = r.activity || {};
      const t = r.typeInfo || {};
      const pStatus = String(r.paymentStatus || '').toUpperCase();
      const fee = r.feeAmount || a.feeAmount || r.payment?.amount || 0;
      const isPaid = r.isPaid || pStatus === 'PAID';
      const isFree = fee === 0 || pStatus === 'FREE';

      if (statusFilter === 'CONFIRMED' && !isPaid && !isFree) return false;
      if (statusFilter === 'PAID' && !isPaid) return false;
      if (statusFilter === 'PENDING' && (isPaid || isFree)) return false;
      if (statusFilter === 'FREE' && (!isFree || isPaid)) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = String(a.title || '').toLowerCase().includes(q);
        const deptMatch = String(a.department || '').toLowerCase().includes(q);
        const typeMatch = String(t.label || a.activityType || a.type || '').toLowerCase().includes(q);
        const regMatch = String(r.registrationNumber || r.registrationId || '').toLowerCase().includes(q);
        const txnMatch = String(r.paymentId || '').toLowerCase().includes(q);
        if (!titleMatch && !deptMatch && !typeMatch && !regMatch && !txnMatch) return false;
      }

      return true;
    });
  }, [regs, statusFilter, searchQuery]);

  // Paginated registrations
  const paginatedRegs = useMemo(() => {
    return filteredRegs.slice(page * pageSize, page * pageSize + pageSize);
  }, [filteredRegs, page, pageSize]);

  return (
    <div style={{ width: '100%', maxWidth: '100%', margin: 0, padding: 0 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
            My Registrations
          </h1>
          <p className="muted" style={{ margin: '0.35rem 0 0', fontSize: '1rem' }}>
            Official overview and records of all university activities you have registered for in the Activity Hub.
          </p>
        </div>

        <button
          type="button"
          onClick={fetchRegistrations}
          disabled={loading}
          className="btn ghost"
          style={{ padding: '8px 16px', fontSize: '13.5px', display: 'flex', alignItems: 'center', gap: '7px' }}
          title="Refresh Registrations"
        >
          <RefreshCw size={15} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} /> Refresh
        </button>
      </div>

      {/* Payment Feedback Banner */}
      {payFeedback && (
        <div
          className={`alert ${payFeedback.type === 'success' ? 'ok' : 'err'}`}
          style={{
            marginBottom: '1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderRadius: '10px'
          }}
        >
          <span>{payFeedback.message}</span>
          <button
            type="button"
            onClick={() => setPayFeedback(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
          width: '100%'
        }}
      >
        <div
          className="card"
          style={{
            padding: '1.25rem 1.4rem',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.35rem',
            marginBottom: 0
          }}
        >
          <span style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.03em' }}>
            Total Registered
          </span>
          <span style={{ fontSize: '2.15rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {stats.total}
          </span>
          <span style={{ fontSize: '12.5px', color: '#94a3b8' }}>
            Across all active portfolios
          </span>
        </div>

        <div
          className="card"
          style={{
            padding: '1.25rem 1.4rem',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.35rem',
            marginBottom: 0
          }}
        >
          <span style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', color: '#16a34a', letterSpacing: '0.03em' }}>
            Confirmed Seats
          </span>
          <span style={{ fontSize: '2.15rem', fontWeight: 800, color: '#16a34a', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {stats.confirmed}
          </span>
          <span style={{ fontSize: '12.5px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '5px' }}>
            <CheckCircle2 size={13} color="#16a34a" /> Verified registrations
          </span>
        </div>

        <div
          className="card"
          style={{
            padding: '1.25rem 1.4rem',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.35rem',
            marginBottom: 0
          }}
        >
          <span style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', color: '#0284c7', letterSpacing: '0.03em' }}>
            Free / Exempted
          </span>
          <span style={{ fontSize: '2.15rem', fontWeight: 800, color: '#0284c7', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {stats.free}
          </span>
          <span style={{ fontSize: '12.5px', color: '#94a3b8' }}>
            No registration fee required
          </span>
        </div>

        <div
          className="card"
          style={{
            padding: '1.25rem 1.4rem',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.35rem',
            marginBottom: 0
          }}
        >
          <span style={{ fontSize: '13px', fontWeight: 700, textTransform: 'uppercase', color: stats.pending > 0 ? '#b45309' : '#047857', letterSpacing: '0.03em' }}>
            Paid / Pending
          </span>
          <span style={{ fontSize: '2.15rem', fontWeight: 800, color: stats.pending > 0 ? '#d97706' : '#047857', letterSpacing: '-0.02em', lineHeight: 1.1 }}>
            {stats.paid} <small style={{ fontSize: '1.15rem', fontWeight: 600, color: '#94a3b8' }}>/ {stats.pending} pending</small>
          </span>
          <span style={{ fontSize: '12.5px', color: '#94a3b8' }}>
            Gateway transaction audit
          </span>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div
        className="card"
        style={{
          padding: '0.85rem 1.25rem',
          borderRadius: '14px',
          backgroundColor: '#ffffff',
          border: '1px solid #e2e8f0',
          marginBottom: '1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          width: '100%'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
          {[
            { id: 'ALL', label: `All Registrations (${stats.total})` },
            { id: 'CONFIRMED', label: `Confirmed (${stats.confirmed})` },
            { id: 'PAID', label: `Paid (${stats.paid})` },
            { id: 'FREE', label: `Free (${stats.free})` },
            { id: 'PENDING', label: `Pending (${stats.pending})` },
          ].map((tab) => {
            const isSel = statusFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.id);
                  setPage(0);
                }}
                style={{
                  padding: '7px 15px',
                  borderRadius: '8px',
                  fontSize: '13.5px',
                  fontWeight: isSel ? 700 : 500,
                  backgroundColor: isSel ? '#0f172a' : '#f1f5f9',
                  color: isSel ? '#ffffff' : '#334155',
                  border: 'none',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div style={{ position: 'relative', width: '290px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Search activity, category, txn..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(0);
            }}
            style={{
              width: '100%',
              padding: '8px 14px 8px 36px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '14px',
              outline: 'none',
              backgroundColor: '#f8fafc'
            }}
          />
        </div>
      </div>

      {/* Content Area */}
      {loading ? (
        <div className="card" style={{ textAlign: 'center', padding: '4rem 1.5rem', borderRadius: '16px', width: '100%' }}>
          <div style={{ display: 'inline-block', width: '30px', height: '30px', border: '3px solid #cbd5e1', borderTopColor: '#2b4fd8', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
          <p className="muted" style={{ marginTop: '1rem', fontWeight: 600 }}>Loading your registrations…</p>
        </div>
      ) : err ? (
        <div className="alert err">{err}</div>
      ) : filteredRegs.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', borderRadius: '16px', border: '2px dashed #cbd5e1', backgroundColor: '#f8fafc', width: '100%' }}>
          <FileText size={44} style={{ color: '#94a3b8', margin: '0 auto 1rem' }} />
          <h3 style={{ margin: '0 0 0.5rem', color: '#1e293b', fontSize: '1.2rem' }}>
            {regs.length === 0 ? 'No Registrations Found' : 'No Registrations Match Filter'}
          </h3>
          <p className="muted" style={{ margin: '0 auto 1.5rem', maxWidth: '420px', fontSize: '0.9rem' }}>
            {regs.length === 0
              ? "You haven't registered for any university activities yet. Check out the available activities and secure your seat!"
              : 'Try clearing your search query or selecting "All Registrations".'}
          </p>
          <Link to="/activities" className="btn primary">
            Explore Available Activities
          </Link>
        </div>
      ) : (
        /* Full-Width Table (No horizontal scrollbar) */
        <div
          className="card"
          style={{
            padding: 0,
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
            width: '100%',
            overflowX: 'auto',
            marginBottom: '1.5rem'
          }}
        >
          <table style={{ width: '100%', minWidth: '900px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
            <thead>
              <tr
                style={{
                  backgroundColor: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                  color: '#334155',
                  fontSize: '13px',
                  fontWeight: 700,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase'
                }}
              >
                <th style={{ padding: '13px 14px', width: '40px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '13px 14px', width: '15%' }}>Registration ID</th>
                <th style={{ padding: '13px 14px', width: '25%' }}>Activity Name</th>
                <th style={{ padding: '13px 14px', width: '15%' }}>Category & Dean</th>
                <th style={{ padding: '13px 14px', width: '10%' }}>Status</th>
                <th style={{ padding: '13px 14px', width: '12%' }}>Payment</th>
                <th style={{ padding: '13px 14px', width: '11%' }}>Registered On</th>
                <th style={{ padding: '13px 16px', minWidth: '130px', textAlign: 'center', whiteSpace: 'nowrap' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedRegs.map((r, idx) => {
                const a = r.activity || {};
                const t = r.typeInfo || {};
                const color = t.color || '#2b4fd8';

                const pStatus = String(r.paymentStatus || (r.feeAmount > 0 ? (r.isPaid ? 'PAID' : 'PENDING') : 'FREE')).toUpperCase();
                const feeAmount = r.feeAmount || a.feeAmount || r.payment?.amount || 0;
                const isPaid = r.isPaid || pStatus === 'PAID';
                const isPending = pStatus === 'PENDING';
                const isFree = feeAmount === 0 || pStatus === 'FREE';

                const fullId = String(r.registrationNumber || r.registrationId || r._id || '');
                const displayId = r.registrationNumber || r.registrationId || (r._id ? `REG-${String(r._id).slice(-8).toUpperCase()}` : '—');

                return (
                  <tr
                    key={r._id || fullId || idx}
                    style={{
                      borderBottom: '1px solid #f1f5f9',
                      transition: 'background-color 0.15s ease'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                  >
                    {/* S.No */}
                    <td style={{ padding: '13px 14px', textAlign: 'center', color: '#64748b', fontWeight: 600, fontSize: '13px' }}>
                      {page * pageSize + idx + 1}
                    </td>

                    {/* Registration ID */}
                    <td style={{ padding: '13px 14px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            fontSize: '12.5px',
                            color: '#1e3a8a',
                            backgroundColor: '#eff6ff',
                            padding: '3px 7px',
                            borderRadius: '4px',
                            maxWidth: '140px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            display: 'inline-block'
                          }}
                          title={fullId}
                        >
                          {displayId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(fullId)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: '2px',
                            color: copiedId === fullId ? '#16a34a' : '#94a3b8'
                          }}
                          title="Copy Full Registration ID"
                        >
                          {copiedId === fullId ? <Check size={13} /> : <Copy size={13} />}
                        </button>
                      </div>
                      {a.academicYear && (
                        <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '3px', fontWeight: 500 }}>
                          AY {a.academicYear}
                        </div>
                      )}
                    </td>

                    {/* Activity Name */}
                    <td style={{ padding: '13px 14px' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '14px', lineHeight: 1.35, marginBottom: '3px' }}>
                        {a.title || 'University Activity'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '5px', color: '#64748b', fontSize: '12.5px' }}>
                        <Calendar size={12} color="#94a3b8" /> {fmt(a.startDate)}{a.endDate && a.endDate !== a.startDate ? ` – ${fmt(a.endDate)}` : ''}
                      </div>
                    </td>

                    {/* Category & Dean */}
                    <td style={{ padding: '13px 14px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          backgroundColor: `${color}15`,
                          color: color,
                          fontSize: '12px',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '4px',
                          border: `1px solid ${color}30`,
                          marginBottom: '3px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {t.label || a.activityType || a.type || 'Activity'}
                      </span>
                      <div style={{ fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap', fontWeight: 500 }}>
                        {a.department ? a.department.replace('Dean – ', '').replace('Dean - ', '') : 'Aditya University'}
                      </div>
                    </td>

                    {/* Status */}
                    <td style={{ padding: '13px 14px' }}>
                      {isPaid || isFree ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#ecfdf5',
                            color: '#15803d',
                            border: '1px solid #86efac',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <CheckCircle2 size={13} color="#15803d" /> Registered
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#fffbeb',
                            color: '#b45309',
                            border: '1px solid #fde68a',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <Clock size={13} color="#b45309" /> Pending
                        </span>
                      )}
                    </td>

                    {/* Payment */}
                    <td style={{ padding: '13px 14px' }}>
                      {isPaid ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#dcfce7',
                            color: '#15803d',
                            border: '1px solid #86efac',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 800,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <CreditCard size={12} color="#15803d" /> Paid {feeAmount > 0 ? `(₹${feeAmount})` : ''}
                        </span>
                      ) : isPending ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#fef3c7',
                            color: '#b45309',
                            border: '1px solid #fde68a',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 800,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <AlertCircle size={12} color="#b45309" /> Pending {feeAmount > 0 ? `(₹${feeAmount})` : ''}
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                            border: '1px solid #e2e8f0',
                            padding: '3px 9px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Free
                        </span>
                      )}

                      {r.paymentId && (
                        <div
                          style={{
                            fontSize: '11.5px',
                            color: '#64748b',
                            fontFamily: 'monospace',
                            marginTop: '3px',
                            maxWidth: '130px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}
                          title={r.paymentId}
                        >
                          {r.paymentId}
                        </div>
                      )}
                    </td>

                    {/* Registered On */}
                    <td style={{ padding: '13px 14px', color: '#64748b' }}>
                      <div style={{ fontWeight: 600, color: '#1e293b', whiteSpace: 'nowrap', fontSize: '13px' }}>{fmt(r.registeredAt)}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748b', whiteSpace: 'nowrap', marginTop: '2px' }}>{fmtTime(r.registeredAt)}</div>
                    </td>

                    {/* Actions */}
                    <td style={{ padding: '13px 16px', textAlign: 'center', whiteSpace: 'nowrap', minWidth: '130px' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', whiteSpace: 'nowrap' }}>
                        {/* View Details */}
                        <button
                          type="button"
                          onClick={() => setSelectedInfo(r)}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '5px 9px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 600,
                            backgroundColor: '#f8fafc',
                            border: '1px solid #cbd5e1',
                            color: '#334155',
                            cursor: 'pointer'
                          }}
                          title="View Submitted Registration Information"
                        >
                          <Eye size={13} /> View
                        </button>

                        {/* Pay Now Button (if pending) */}
                        {isPending && (
                          <button
                            type="button"
                            onClick={() => handlePayNow(r)}
                            disabled={payingId === fullId}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '5px 10px',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: 700,
                              backgroundColor: '#2563eb',
                              color: '#ffffff',
                              border: 'none',
                              cursor: 'pointer'
                            }}
                          >
                            {payingId === fullId ? '...' : `Pay ₹${feeAmount}`}
                            <ArrowRight size={12} />
                          </button>
                        )}

                        {/* Receipt Link (if paid) */}
                        {isPaid && (
                          <Link
                            to="/my-payments"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '5px 9px',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: 700,
                              backgroundColor: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              color: '#0f172a'
                            }}
                            title="View Official Receipt"
                          >
                            <Receipt size={12} /> Receipt
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Table Pagination */}
          {filteredRegs.length > pageSize && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '12px 18px',
                borderTop: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                fontSize: '13px',
                color: '#64748b'
              }}
            >
              <div>
                Showing <b>{page * pageSize + 1}</b> to <b>{Math.min((page + 1) * pageSize, filteredRegs.length)}</b> of <b>{filteredRegs.length}</b> registrations
              </div>

              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(p - 1, 0))}
                  disabled={page === 0}
                  className="btn ghost"
                  style={{ padding: '4px 11px', fontSize: '12.5px' }}
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(p + 1, Math.ceil(filteredRegs.length / pageSize) - 1))}
                  disabled={(page + 1) * pageSize >= filteredRegs.length}
                  className="btn ghost"
                  style={{ padding: '4px 11px', fontSize: '12.5px' }}
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Submitted Registration Information Modal */}
      {selectedInfo && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem'
          }}
          onClick={() => setSelectedInfo(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '680px',
              width: '100%',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 20px 40px rgba(15, 23, 42, 0.25)',
              border: '1px solid #e2e8f0'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '1.25rem 1.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTopLeftRadius: '16px',
                borderTopRightRadius: '16px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <FileText size={22} color="#60a5fa" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.25rem', color: '#ffffff', fontWeight: 800 }}>
                    Submitted Registration Information
                  </h3>
                  <small style={{ color: '#cbd5e1', fontSize: '13px' }}>
                    {selectedInfo.registrationNumber || selectedInfo.registrationId || selectedInfo._id}
                  </small>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInfo(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#cbd5e1',
                  cursor: 'pointer',
                  padding: '4px',
                  display: 'flex'
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Content */}
            <div style={{ padding: '1.5rem', backgroundColor: '#f8fafc' }}>
              {/* Activity Info Banner */}
              <div
                style={{
                  padding: '1.15rem 1.25rem',
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  marginBottom: '1.25rem'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      backgroundColor: '#eff6ff',
                      color: '#2563eb',
                      padding: '3px 9px',
                      borderRadius: '4px'
                    }}
                  >
                    {selectedInfo.typeInfo?.label || selectedInfo.activity?.activityType || 'Activity'}
                  </span>
                  <span style={{ fontSize: '13px', color: '#64748b', fontWeight: 500 }}>
                    · {selectedInfo.activity?.department || 'Aditya University'}
                  </span>
                </div>
                <h4 style={{ margin: '0 0 8px', fontSize: '1.2rem', fontWeight: 700, color: '#0f172a' }}>
                  {selectedInfo.activity?.title}
                </h4>
                <div style={{ display: 'flex', gap: '1.5rem', flexWrap: 'wrap', fontSize: '13.5px', color: '#64748b' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <Calendar size={14} color="#94a3b8" /> {fmt(selectedInfo.activity?.startDate)} {selectedInfo.activity?.endDate ? `– ${fmt(selectedInfo.activity?.endDate)}` : ''}
                  </span>
                  <span>Registered: <b style={{ color: '#1e293b' }}>{fmt(selectedInfo.registeredAt)}</b></span>
                </div>
              </div>

              {/* Submitted Form Fields */}
              <div
                style={{
                  padding: '1.25rem',
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  marginBottom: '1.25rem'
                }}
              >
                <h4 style={{ margin: '0 0 0.85rem', fontSize: '13px', fontWeight: 800, textTransform: 'uppercase', color: '#475569', letterSpacing: '0.04em' }}>
                  Participant Details
                </h4>

                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
                    gap: '1.15rem'
                  }}
                >
                  {selectedInfo.formData && Object.keys(selectedInfo.formData).length > 0 ? (
                    Object.entries(selectedInfo.formData).map(([k, v]) => (
                      <div key={k} style={{ padding: '4px 0' }}>
                        <span style={{ display: 'block', fontSize: '12.5px', fontWeight: 600, color: '#64748b', textTransform: 'capitalize' }}>
                          {k.replace(/([A-Z])/g, ' $1')}
                        </span>
                        <span style={{ fontWeight: 700, color: '#0f172a', fontSize: '14.5px' }}>
                          {String(v || '—')}
                        </span>
                      </div>
                    ))
                  ) : (
                    <div style={{ color: '#64748b', fontSize: '13.5px' }}>
                      Standard participant registration on file.
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Summary Box */}
              <div
                style={{
                  padding: '1.15rem 1.25rem',
                  backgroundColor: '#ffffff',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '1rem'
                }}
              >
                <div>
                  <div style={{ fontSize: '13px', color: '#64748b', fontWeight: 500 }}>Payment Status</div>
                  <div
                    style={{
                      fontSize: '15.5px',
                      fontWeight: 800,
                      marginTop: '2px',
                      color: selectedInfo.isPaid || selectedInfo.paymentStatus === 'PAID' ? '#15803d' : selectedInfo.paymentStatus === 'PENDING' ? '#b45309' : '#0369a1'
                    }}
                  >
                    {selectedInfo.isPaid || selectedInfo.paymentStatus === 'PAID'
                      ? `PAID (₹${selectedInfo.feeAmount || selectedInfo.payment?.amount || 0})`
                      : selectedInfo.paymentStatus === 'PENDING'
                        ? `PENDING (₹${selectedInfo.feeAmount || selectedInfo.payment?.amount || 0})`
                        : 'FREE (No Fee)'}
                  </div>
                  {selectedInfo.paymentId && (
                    <small style={{ color: '#64748b', fontFamily: 'monospace', fontSize: '12.5px', display: 'block', marginTop: '3px' }}>Txn: {selectedInfo.paymentId}</small>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {selectedInfo.paymentStatus === 'PENDING' && (
                    <button
                      type="button"
                      onClick={() => handlePayNow(selectedInfo)}
                      disabled={payingId === (selectedInfo.registrationNumber || selectedInfo._id)}
                      className="btn primary"
                      style={{ padding: '7px 16px', fontSize: '13.5px', fontWeight: 700 }}
                    >
                      Pay Now (₹{selectedInfo.feeAmount || selectedInfo.payment?.amount || 0})
                    </button>
                  )}
                  {selectedInfo.paymentStatus === 'PAID' && (
                    <Link
                      to="/my-payments"
                      className="btn ghost"
                      style={{ padding: '7px 16px', fontSize: '13.5px', fontWeight: 700 }}
                    >
                      View Receipt
                    </Link>
                  )}
                </div>
              </div>
            </div>

            {/* Modal Actions */}
            <div
              style={{
                padding: '1rem 1.5rem',
                backgroundColor: '#ffffff',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'flex-end',
                borderBottomLeftRadius: '16px',
                borderBottomRightRadius: '16px'
              }}
            >
              <button
                type="button"
                onClick={() => setSelectedInfo(null)}
                className="btn ghost"
                style={{ padding: '7px 18px', fontSize: '13.5px', fontWeight: 600 }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
