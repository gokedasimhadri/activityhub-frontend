import { useEffect, useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Receipt,
  Search,
  Printer,
  X,
  ArrowRight,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Eye,
  FileText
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

export default function StudentMyPayments() {
  const [paymentsData, setPaymentsData] = useState({ count: 0, paidCount: 0, pendingCount: 0, totalPaid: 0, payments: [] });
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [filterTab, setFilterTab] = useState('ALL'); // ALL, PAID, PENDING
  const [searchQuery, setSearchQuery] = useState('');
  const [activeReceipt, setActiveReceipt] = useState(null);
  const [payingId, setPayingId] = useState(null);
  const [payFeedback, setPayFeedback] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  // Pagination states
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(10);

  const handleCopy = (text) => {
    if (!text) return;
    navigator.clipboard?.writeText(text);
    setCopiedId(text);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const fetchPayments = async () => {
    try {
      const res = await api.get('/student/my-payments');
      const data = res.data || {};
      setPaymentsData({
        count: data.count || 0,
        paidCount: data.paidCount || 0,
        pendingCount: data.pendingCount || 0,
        totalPaid: data.totalPaid || 0,
        payments: Array.isArray(data.payments) ? data.payments : []
      });
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPayments();
  }, []);

  const handlePayNow = async (p) => {
    const regId = p.registrationId || p._id;
    setPayingId(regId);
    setPayFeedback(null);

    try {
      const res = await api.post('/student/initiate-payment', {
        registrationNumber: regId
      });
      const payData = res.data || {};

      if (payData.alreadyPaid) {
        setPayFeedback({ type: 'success', message: 'This registration is already confirmed and paid!' });
        await fetchPayments();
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
        description: `Fee: ${payData.activityTitle || p.activityTitle}`,
        order_id: payData.orderId,
        prefill: {
          name: payData.studentName || p.studentName,
          email: payData.email || '',
          contact: payData.phone || ''
        },
        notes: {
          registrationNumber: payData.registrationNumber || regId,
          rollNumber: payData.rollNumber || p.rollNumber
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
              message: `Payment of ₹${payData.amount || p.amount} verified successfully! Your registration is confirmed.`
            });
            await fetchPayments();
          } catch (verErr) {
            console.error('Payment verification error:', verErr);
            setPayFeedback({
              type: 'err',
              message: 'Payment received but verification encountered an issue. Refreshing status…'
            });
            await fetchPayments();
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
        message: err.response?.data?.message || err.message || 'Payment initiation failed'
      });
      setPayingId(null);
    }
  };

  // KPI Stats
  const stats = useMemo(() => {
    const list = paymentsData.payments || [];
    const total = list.length;
    let paidCount = 0;
    let pendingCount = 0;
    let totalPaidAmount = 0;

    list.forEach((p) => {
      const pStatus = String(p.paymentStatus || '').toUpperCase();
      const isPaid = p.isPaid || pStatus === 'PAID';
      const amt = Number(p.amount) || 0;
      if (isPaid) {
        paidCount += 1;
        totalPaidAmount += amt;
      } else if (pStatus === 'PENDING' || amt > 0) {
        pendingCount += 1;
      }
    });

    return {
      total,
      paidCount: paymentsData.paidCount || paidCount,
      pendingCount: paymentsData.pendingCount || pendingCount,
      totalPaidAmount: paymentsData.totalPaid || totalPaidAmount
    };
  }, [paymentsData]);

  // Filtered Payments
  const filteredPayments = useMemo(() => {
    return paymentsData.payments.filter((p) => {
      const pStatus = String(p.paymentStatus || '').toUpperCase();
      const isPaid = p.isPaid || pStatus === 'PAID';
      const isPending = pStatus === 'PENDING';

      if (filterTab === 'PAID' && !isPaid) return false;
      if (filterTab === 'PENDING' && !isPending) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const titleMatch = String(p.activityTitle || '').toLowerCase().includes(q);
        const refMatch = String(p.paymentId || '').toLowerCase().includes(q);
        const regMatch = String(p.registrationId || '').toLowerCase().includes(q);
        const deptMatch = String(p.department || '').toLowerCase().includes(q);
        const typeMatch = String(p.activityType || '').toLowerCase().includes(q);
        if (!titleMatch && !refMatch && !regMatch && !deptMatch && !typeMatch) return false;
      }
      return true;
    });
  }, [paymentsData.payments, filterTab, searchQuery]);

  // Paginated Payments
  const paginatedPayments = useMemo(() => {
    return filteredPayments.slice(page * pageSize, page * pageSize + pageSize);
  }, [filteredPayments, page, pageSize]);

  // Isolated single-page receipt print
  const handlePrintReceipt = () => {
    if (!activeReceipt) return;

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow.document;
    doc.open();
    doc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Receipt - ${activeReceipt.registrationId || 'Payment'}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 10mm 15mm;
            }
            * {
              box-sizing: border-box;
              margin: 0;
              padding: 0;
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            }
            html, body {
              background: #ffffff;
              color: #0f172a;
              height: 100%;
              overflow: hidden;
            }
            .receipt-container {
              max-width: 620px;
              margin: 0 auto;
              border: 1px solid #e2e8f0;
              border-radius: 12px;
              overflow: hidden;
              page-break-inside: avoid;
              page-break-after: avoid;
            }
            .receipt-header {
              background: #0f172a;
              color: #ffffff;
              padding: 14px 18px;
              display: flex;
              align-items: center;
              justify-content: space-between;
            }
            .receipt-header h2 {
              font-size: 15px;
              font-weight: 800;
              margin: 0 0 2px;
              letter-spacing: -0.01em;
            }
            .receipt-header p {
              font-size: 11px;
              color: #93c5fd;
              margin: 0;
            }
            .receipt-body {
              padding: 16px 20px;
            }
            .status-banner {
              text-align: center;
              padding-bottom: 10px;
              margin-bottom: 12px;
              border-bottom: 1px dashed #cbd5e1;
            }
            .status-tag {
              display: inline-block;
              color: #16a34a;
              font-weight: 800;
              font-size: 12px;
              margin-bottom: 2px;
            }
            .amount {
              font-size: 28px;
              font-weight: 900;
              color: #0f172a;
              margin: 2px 0;
            }
            .ref {
              font-size: 11.5px;
              color: #64748b;
            }
            .ref code {
              font-family: monospace;
              font-weight: 700;
              color: #0f172a;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              border: 1px solid #e2e8f0;
              border-radius: 8px;
              overflow: hidden;
              font-size: 12.5px;
            }
            tr {
              border-bottom: 1px solid #e2e8f0;
            }
            tr:last-child {
              border-bottom: none;
            }
            td {
              padding: 7px 12px;
              vertical-align: middle;
            }
            td.label {
              width: 38%;
              background: #f8fafc;
              color: #64748b;
              font-weight: 600;
              border-right: 1px solid #e2e8f0;
            }
            td.val {
              color: #0f172a;
              font-weight: 600;
            }
            .mono {
              font-family: monospace;
              font-weight: 700;
            }
            .total-row {
              background: #f0fdf4 !important;
            }
            .total-row td.label {
              background: #ecfdf5 !important;
              color: #166534 !important;
              font-weight: 800 !important;
              border-right: 1px solid #bbf7d0 !important;
            }
            .total-row td.val {
              color: #15803d !important;
              font-weight: 900 !important;
              font-size: 14.5px !important;
            }
            .receipt-footer {
              text-align: center;
              margin-top: 10px;
              font-size: 10.5px;
              color: #94a3b8;
            }
          </style>
        </head>
        <body>
          <div class="receipt-container">
            <div class="receipt-header">
              <div>
                <h2>Official Payment Receipt</h2>
                <p>Aditya University · Activity Hub</p>
              </div>
              <div style="font-size: 10.5px; color: #cbd5e1; text-align: right;">
                <b>Verified Transaction</b><br/>
                Gateway: Razorpay Secure
              </div>
            </div>
            <div class="receipt-body">
              <div class="status-banner">
                <div class="status-tag">✓ PAYMENT SUCCESSFUL</div>
                <div class="amount">₹${activeReceipt.amount}</div>
                <div class="ref">Transaction ID: <code>${activeReceipt.paymentId || 'N/A'}</code></div>
              </div>

              <table>
                <tbody>
                  <tr>
                    <td class="label">Participant Name</td>
                    <td class="val">${activeReceipt.studentName || ''}</td>
                  </tr>
                  <tr>
                    <td class="label">Roll Number</td>
                    <td class="val mono">${activeReceipt.rollNumber || ''}</td>
                  </tr>
                  <tr>
                    <td class="label">Registration Number</td>
                    <td class="val mono" style="color: #2563eb;">${activeReceipt.registrationId || ''}</td>
                  </tr>
                  <tr>
                    <td class="label">Activity Name</td>
                    <td class="val">${activeReceipt.activityTitle || ''}</td>
                  </tr>
                  <tr>
                    <td class="label">Organizing Department</td>
                    <td class="val">${activeReceipt.department || ''}</td>
                  </tr>
                  <tr>
                    <td class="label">Date & Time of Payment</td>
                    <td class="val">${fmt(activeReceipt.paidAt)} ${fmtTime(activeReceipt.paidAt)}</td>
                  </tr>
                  <tr>
                    <td class="label">Payment Mode</td>
                    <td class="val">Razorpay Online PG (UPI / NetBanking / Cards)</td>
                  </tr>
                  <tr class="total-row">
                    <td class="label">Total Received</td>
                    <td class="val">₹${activeReceipt.amount} INR</td>
                  </tr>
                </tbody>
              </table>

              <div class="receipt-footer">
                This is a computer-generated official receipt issued by Aditya University. No signature required.
              </div>
            </div>
          </div>
        </body>
      </html>
    `);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow.focus();
      iframe.contentWindow.print();
      setTimeout(() => {
        document.body.removeChild(iframe);
      }, 1500);
    }, 250);
  };

  return (
    <div style={{ width: '100%', maxWidth: '100%', margin: 0, padding: 0 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div
            style={{
              width: '42px',
              height: '42px',
              borderRadius: '12px',
              backgroundColor: '#0f2942',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 10px rgba(15, 41, 66, 0.15)'
            }}
          >
            <CreditCard size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.85rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em', margin: 0 }}>
              My Payments
            </h1>
            <p className="muted" style={{ margin: '0.35rem 0 0', fontSize: '0.92rem' }}>
              Official payment receipts and fee transaction history for university activities.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={fetchPayments}
          disabled={loading}
          className="btn ghost"
          style={{ padding: '7px 14px', fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}
          title="Refresh Payments"
        >
          <RefreshCw size={14} style={{ animation: loading ? 'spin 1s linear infinite' : 'none' }} /> Refresh
        </button>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .spin {
          animation: spin 1s linear infinite;
        }
      `}</style>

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

      {/* Summary KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem'
        }}
      >
        <div
          className="card"
          style={{
            padding: '1.15rem 1.4rem',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
            marginBottom: 0
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
            Total Fees Paid
          </span>
          <span style={{ fontSize: '1.85rem', fontWeight: 800, color: '#047857', letterSpacing: '-0.02em' }}>
            ₹{stats.totalPaidAmount}
          </span>
          <span style={{ fontSize: '12px', color: '#94a3b8' }}>
            Across {stats.paidCount} paid registration{stats.paidCount === 1 ? '' : 's'}
          </span>
        </div>

        <div
          className="card"
          style={{
            padding: '1.15rem 1.4rem',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
            marginBottom: 0
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: '#64748b' }}>
            Completed Payments
          </span>
          <span style={{ fontSize: '1.85rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
            {stats.paidCount}
          </span>
          <span style={{ fontSize: '12px', color: '#16a34a', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <CheckCircle2 size={13} /> Fully verified via Razorpay
          </span>
        </div>

        <div
          className="card"
          style={{
            padding: '1.15rem 1.4rem',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.03)',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.3rem',
            marginBottom: 0
          }}
        >
          <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', color: stats.pendingCount > 0 ? '#b45309' : '#2563eb' }}>
            Total Registrations
          </span>
          <span style={{ fontSize: '1.85rem', fontWeight: 800, color: stats.pendingCount > 0 ? '#d97706' : '#2563eb', letterSpacing: '-0.02em' }}>
            {stats.total}
          </span>
          <span style={{ fontSize: '12px', color: '#94a3b8' }}>
            {stats.pendingCount > 0 ? `${stats.pendingCount} pending payment` : 'All payments completed'}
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
            { id: 'ALL', label: `All Payments (${stats.total})` },
            { id: 'PAID', label: `Paid (${stats.paidCount})` },
            { id: 'PENDING', label: `Pending (${stats.pendingCount})` },
          ].map((tab) => {
            const isSel = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setFilterTab(tab.id);
                  setPage(0);
                }}
                style={{
                  padding: '6px 13px',
                  borderRadius: '8px',
                  fontSize: '12.5px',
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

        <div style={{ position: 'relative', width: '280px' }}>
          <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
          <input
            type="text"
            placeholder="Search activity, txn ID, reg ID..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(0);
            }}
            style={{
              width: '100%',
              padding: '7px 12px 7px 34px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '13px',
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
          <p className="muted" style={{ marginTop: '1rem', fontWeight: 600 }}>Loading payment records…</p>
        </div>
      ) : err ? (
        <div className="alert err">{err}</div>
      ) : filteredPayments.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem', borderRadius: '16px', border: '2px dashed #cbd5e1', backgroundColor: '#f8fafc', width: '100%' }}>
          <CreditCard size={44} style={{ color: '#94a3b8', margin: '0 auto 1rem' }} />
          <h3 style={{ margin: '0 0 0.5rem', color: '#1e293b', fontSize: '1.2rem' }}>
            {paymentsData.payments.length === 0 ? 'No Payment Records Found' : 'No Payments Match Filter'}
          </h3>
          <p className="muted" style={{ margin: '0 auto 1.5rem', maxWidth: '420px', fontSize: '0.9rem' }}>
            {paymentsData.payments.length === 0
              ? 'When you register for fee-based university activities and complete payment, your receipts and transaction details will appear here.'
              : 'Try clearing your search query or selecting "All Payments".'}
          </p>
          <Link to="/activities" className="btn primary">
            Explore Available Activities
          </Link>
        </div>
      ) : (
        /* Full-Width Tabular View (No horizontal scrollbar) */
        <div
          className="card"
          style={{
            padding: 0,
            border: '1px solid #e2e8f0',
            borderRadius: '14px',
            backgroundColor: '#ffffff',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.03)',
            width: '100%',
            overflow: 'hidden',
            marginBottom: '1.5rem'
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '14px' }}>
            <thead>
              <tr
                style={{
                  backgroundColor: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                  color: '#334155',
                  fontSize: '13px',
                  fontWeight: 700,
                  letterSpacing: '0.02em',
                }}
              >
                <th style={{ padding: '14px 16px', width: '45px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '14px 16px', width: '16%' }}>Registration ID</th>
                <th style={{ padding: '14px 16px', width: '27%' }}>Activity Name</th>
                <th style={{ padding: '14px 16px', width: '15%' }}>Category & Dean</th>
                <th style={{ padding: '14px 16px', width: '11%' }}>Fee Amount</th>
                <th style={{ padding: '14px 16px', width: '11%' }}>Status</th>
                <th style={{ padding: '14px 16px', width: '12%' }}>Date / Txn Ref</th>
                <th style={{ padding: '14px 16px', width: '9%', textAlign: 'center' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedPayments.map((p, idx) => {
                const isPaid = p.isPaid;
                const isPending = p.paymentStatus === 'PENDING';
                const fullRegId = String(p.registrationId || p._id || '');
                const displayId = p.registrationId || (p._id ? `REG-${String(p._id).slice(-8).toUpperCase()}` : '—');

                return (
                  <tr
                    key={p._id || fullRegId || idx}
                    style={{
                      borderBottom: '1px solid #f1f5f9',
                      transition: 'background-color 0.15s ease'
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.backgroundColor = '#f8fafc')}
                    onMouseLeave={(e) => (e.currentTarget.style.backgroundColor = 'transparent')}
                  >
                    {/* S.No */}
                    <td style={{ padding: '14px 16px', textAlign: 'center', color: '#64748b', fontWeight: 700, fontSize: '13.5px' }}>
                      {page * pageSize + idx + 1}
                    </td>

                    {/* Registration ID */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 800,
                            fontSize: '13px',
                            color: '#1e3a8a',
                            backgroundColor: '#eff6ff',
                            padding: '3px 8px',
                            borderRadius: '5px',
                            maxWidth: '160px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            display: 'inline-block'
                          }}
                          title={fullRegId}
                        >
                          {displayId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopy(fullRegId)}
                          style={{
                            background: 'none',
                            border: 'none',
                            cursor: 'pointer',
                            padding: '3px',
                            color: copiedId === fullRegId ? '#16a34a' : '#94a3b8'
                          }}
                          title="Copy Full Registration ID"
                        >
                          {copiedId === fullRegId ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#94a3b8', marginTop: '3px' }}>
                        Aditya Activity Hub
                      </div>
                    </td>

                    {/* Activity Name */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '14.5px', lineHeight: 1.4, marginBottom: '4px' }}>
                        {p.activityTitle || 'University Activity'}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '12.5px' }}>
                        <Calendar size={13} color="#94a3b8" /> Event Date: {fmt(p.startDate)}
                      </div>
                    </td>

                    {/* Category & Dean */}
                    <td style={{ padding: '14px 16px' }}>
                      <span
                        style={{
                          display: 'inline-block',
                          backgroundColor: '#f1f5f9',
                          color: '#334155',
                          fontSize: '12px',
                          fontWeight: 700,
                          padding: '3px 8px',
                          borderRadius: '5px',
                          border: '1px solid #e2e8f0',
                          marginBottom: '3px',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {p.activityType || 'Activity'}
                      </span>
                      <div style={{ fontSize: '12px', color: '#64748b', whiteSpace: 'nowrap' }}>
                        {p.department ? p.department.replace('Dean – ', '').replace('Dean - ', '') : 'Aditya University'}
                      </div>
                    </td>

                    {/* Amount */}
                    <td style={{ padding: '14px 16px' }}>
                      <div style={{ fontSize: '15.5px', fontWeight: 800, color: '#0f172a' }}>
                        ₹{p.amount}
                      </div>
                      <div style={{ fontSize: '11.5px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                        <ShieldCheck size={13} color="#16a34a" /> Razorpay
                      </div>
                    </td>

                    {/* Status */}
                    <td style={{ padding: '14px 16px' }}>
                      {isPaid ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            backgroundColor: '#ecfdf5',
                            color: '#15803d',
                            border: '1px solid #86efac',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <CheckCircle2 size={12} color="#15803d" /> Paid
                        </span>
                      ) : isPending ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            backgroundColor: '#fffbeb',
                            color: '#b45309',
                            border: '1px solid #fde68a',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <AlertCircle size={12} color="#b45309" /> Pending
                        </span>
                      ) : (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                            border: '1px solid #e2e8f0',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: 700,
                            whiteSpace: 'nowrap'
                          }}
                        >
                          Free
                        </span>
                      )}
                    </td>

                    {/* Date / Txn Ref */}
                    <td style={{ padding: '12px 14px', color: '#64748b', fontSize: '12px' }}>
                      {isPaid ? (
                        <>
                          <div style={{ fontWeight: 600, color: '#334155', whiteSpace: 'nowrap' }}>
                            {fmt(p.paidAt)} {fmtTime(p.paidAt)}
                          </div>
                          {p.paymentId && (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '3px', marginTop: '2px' }}>
                              <span
                                style={{
                                  fontSize: '10.5px',
                                  color: '#0f172a',
                                  fontFamily: 'monospace',
                                  backgroundColor: '#f8fafc',
                                  padding: '1px 4px',
                                  borderRadius: '3px',
                                  maxWidth: '110px',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  display: 'inline-block'
                                }}
                                title={p.paymentId}
                              >
                                {p.paymentId}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCopy(p.paymentId)}
                                style={{
                                  background: 'none',
                                  border: 'none',
                                  cursor: 'pointer',
                                  padding: '1px',
                                  color: copiedId === p.paymentId ? '#16a34a' : '#94a3b8'
                                }}
                                title="Copy Transaction ID"
                              >
                                {copiedId === p.paymentId ? <Check size={10} /> : <Copy size={10} />}
                              </button>
                            </div>
                          )}
                        </>
                      ) : (
                        <>
                          <div style={{ color: '#94a3b8', fontStyle: 'italic', whiteSpace: 'nowrap' }}>
                            Awaiting Payment
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#94a3b8', whiteSpace: 'nowrap', marginTop: '2px' }}>
                            Reg: {fmt(p.registeredAt)}
                          </div>
                        </>
                      )}
                    </td>

                    {/* Action */}
                    <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '5px', whiteSpace: 'nowrap' }}>
                        {isPaid && (
                          <button
                            type="button"
                            onClick={() => setActiveReceipt(p)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '5px 9px',
                              borderRadius: '6px',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              backgroundColor: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              color: '#0f172a',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                            title="View Official Receipt"
                          >
                            <Receipt size={13} color="#2563eb" /> Receipt
                          </button>
                        )}

                        {isPending && (
                          <button
                            type="button"
                            onClick={() => handlePayNow(p)}
                            disabled={payingId === fullRegId}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '5px 10px',
                              borderRadius: '6px',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              backgroundColor: '#2563eb',
                              color: '#ffffff',
                              border: 'none',
                              cursor: payingId === fullRegId ? 'not-allowed' : 'pointer',
                              opacity: payingId === fullRegId ? 0.75 : 1
                            }}
                          >
                            {payingId === fullRegId ? (
                              <>
                                <Loader2 size={12} className="spin" /> Opening…
                              </>
                            ) : (
                              <>
                                Pay ₹{p.amount} <ArrowRight size={12} />
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Pagination Toolbar */}
          {filteredPayments.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '10px 16px',
                borderTop: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                fontSize: '12.5px',
                color: '#64748b',
                flexWrap: 'wrap',
                gap: '0.75rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span>Rows per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(0);
                  }}
                  style={{
                    padding: '3px 8px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    fontSize: '12px',
                    minWidth: '60px',
                    backgroundColor: '#ffffff'
                  }}
                >
                  <option value={5}>5</option>
                  <option value={10}>10</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                </select>
                <span>
                  Showing {Math.min(filteredPayments.length, page * pageSize + 1)}–
                  {Math.min(filteredPayments.length, (page + 1) * pageSize)} of {filteredPayments.length} records
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  disabled={page === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: page === 0 ? '#f1f5f9' : '#ffffff',
                    color: page === 0 ? '#94a3b8' : '#334155',
                    cursor: page === 0 ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  <ChevronLeft size={14} />
                </button>
                <span style={{ fontWeight: 600, color: '#334155', fontSize: '12px', padding: '0 4px' }}>
                  {page + 1} / {Math.max(1, Math.ceil(filteredPayments.length / pageSize))}
                </span>
                <button
                  type="button"
                  disabled={(page + 1) * pageSize >= filteredPayments.length}
                  onClick={() => setPage((p) => p + 1)}
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: (page + 1) * pageSize >= filteredPayments.length ? '#f1f5f9' : '#ffffff',
                    color: (page + 1) * pageSize >= filteredPayments.length ? '#94a3b8' : '#334155',
                    cursor: (page + 1) * pageSize >= filteredPayments.length ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Printable Receipt Modal */}
      {activeReceipt && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9999,
            padding: '1rem'
          }}
          onClick={() => setActiveReceipt(null)}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              maxWidth: '560px',
              width: '100%',
              overflow: 'hidden',
              boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
              position: 'relative'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Top Bar */}
            <div
              style={{
                background: 'linear-gradient(135deg, #0f2942 0%, #1e3a8a 100%)',
                color: '#ffffff',
                padding: '1.25rem 1.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                <Receipt size={22} style={{ color: '#93c5fd' }} />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700 }}>
                    Official Payment Receipt
                  </h3>
                  <small style={{ color: '#93c5fd', fontSize: '12px' }}>
                    Aditya University · Activity Hub
                  </small>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveReceipt(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#ffffff',
                  cursor: 'pointer',
                  padding: '4px'
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Receipt Body */}
            <div style={{ padding: '1.75rem 2rem' }}>
              <div style={{ textAlign: 'center', marginBottom: '1.5rem', borderBottom: '1px dashed #cbd5e1', paddingBottom: '1.25rem' }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: '#16a34a', fontWeight: 700, fontSize: '15px', marginBottom: '0.25rem' }}>
                  <CheckCircle2 size={18} /> PAYMENT SUCCESSFUL
                </div>
                <div style={{ fontSize: '2.2rem', fontWeight: 800, color: '#0f172a', margin: '0.2rem 0' }}>
                  ₹{activeReceipt.amount}
                </div>
                <div style={{ fontSize: '12.5px', color: '#64748b' }}>
                  Transaction ID: <span style={{ fontFamily: 'monospace', fontWeight: 700, color: '#0f172a' }}>{activeReceipt.paymentId || 'N/A'}</span>
                </div>
              </div>

              {/* Receipt Details Table */}
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  borderRadius: '8px',
                  overflow: 'hidden',
                  border: '1px solid #e2e8f0',
                  fontSize: '13.5px'
                }}
              >
                <tbody>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', backgroundColor: '#f8fafc', color: '#64748b', fontWeight: 600, width: '38%', borderRight: '1px solid #e2e8f0' }}>
                      Participant Name
                    </td>
                    <td style={{ padding: '10px 14px', color: '#0f172a', fontWeight: 700 }}>
                      {activeReceipt.studentName}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', backgroundColor: '#f8fafc', color: '#64748b', fontWeight: 600, borderRight: '1px solid #e2e8f0' }}>
                      Roll Number
                    </td>
                    <td style={{ padding: '10px 14px', color: '#0f172a', fontWeight: 700, fontFamily: 'monospace' }}>
                      {activeReceipt.rollNumber}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', backgroundColor: '#f8fafc', color: '#64748b', fontWeight: 600, borderRight: '1px solid #e2e8f0' }}>
                      Registration Number
                    </td>
                    <td style={{ padding: '10px 14px', color: '#2563eb', fontWeight: 700, fontFamily: 'monospace' }}>
                      {activeReceipt.registrationId}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', backgroundColor: '#f8fafc', color: '#64748b', fontWeight: 600, borderRight: '1px solid #e2e8f0' }}>
                      Activity Name
                    </td>
                    <td style={{ padding: '10px 14px', color: '#0f172a', fontWeight: 700 }}>
                      {activeReceipt.activityTitle}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', backgroundColor: '#f8fafc', color: '#64748b', fontWeight: 600, borderRight: '1px solid #e2e8f0' }}>
                      Organizing Department
                    </td>
                    <td style={{ padding: '10px 14px', color: '#334155' }}>
                      {activeReceipt.department}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', backgroundColor: '#f8fafc', color: '#64748b', fontWeight: 600, borderRight: '1px solid #e2e8f0' }}>
                      Date & Time of Payment
                    </td>
                    <td style={{ padding: '10px 14px', color: '#334155' }}>
                      {fmt(activeReceipt.paidAt)} {fmtTime(activeReceipt.paidAt)}
                    </td>
                  </tr>
                  <tr style={{ borderBottom: '1px solid #e2e8f0' }}>
                    <td style={{ padding: '10px 14px', backgroundColor: '#f8fafc', color: '#64748b', fontWeight: 600, borderRight: '1px solid #e2e8f0' }}>
                      Payment Mode
                    </td>
                    <td style={{ padding: '10px 14px', color: '#334155' }}>
                      Razorpay Online PG (UPI / NetBanking / Cards)
                    </td>
                  </tr>
                  <tr style={{ backgroundColor: '#f0fdf4' }}>
                    <td style={{ padding: '12px 14px', backgroundColor: '#ecfdf5', color: '#166534', fontWeight: 800, fontSize: '14px', borderRight: '1px solid #bbf7d0' }}>
                      Total Received
                    </td>
                    <td style={{ padding: '12px 14px', color: '#15803d', fontWeight: 900, fontSize: '1.2rem' }}>
                      ₹{activeReceipt.amount} INR
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {/* Modal Actions */}
            <div
              style={{
                backgroundColor: '#f8fafc',
                borderTop: '1px solid #e2e8f0',
                padding: '1rem 1.5rem',
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '0.75rem'
              }}
            >
              <button
                type="button"
                className="btn ghost"
                onClick={() => setActiveReceipt(null)}
                style={{ fontSize: '13px' }}
              >
                Close
              </button>
              <button
                type="button"
                className="btn primary"
                onClick={handlePrintReceipt}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '13px' }}
              >
                <Printer size={15} /> Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
