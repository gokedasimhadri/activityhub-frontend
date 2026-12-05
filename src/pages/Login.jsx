import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { errMsg } from '../api';

const forms = [
  ['2.6', 'Workshops organized', '#2b4fd8'],
  ['2.7', 'Guest lectures', '#0f9d8a'],
  ['2.10', 'Industrial visits', '#0369a1'],
  ['5.4', 'Extension & outreach', '#15803d'],
  ['5.5', 'Student clubs', '#ea580c'],
  ['6.2', 'Entrepreneurship events', '#be123c']
];

export default function Login() {
  const { login } = useAuth();

  const [emailOrRoll, setEmailOrRoll] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    setSubmitting(true);
    try {
      await login(emailOrRoll.trim(), password);
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="login">
      <section className="hero">
        <h1>Every workshop, lecture and visit, recorded once.</h1>
        <p>Students can discover upcoming department events, register instantly, and manage participations.</p>
        <ul className="formlist">
          {forms.map(([n, t, c]) => (
            <li key={n} style={{ '--c': c }}>
              <b>Form {n}</b>
              <span>{t}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <form onSubmit={submit} className="loginform">
          <h2>Student Log In</h2>

          <label>
            Email or Roll Number
            <input
              type="text"
              required
              value={emailOrRoll}
              onChange={(e) => setEmailOrRoll(e.target.value)}
              placeholder="Enter rollnumber or email id"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </label>

          {err && <div className="alert err">{err}</div>}

          <button className="btn primary wide" disabled={submitting}>
            {submitting ? 'Please wait…' : 'Log In'}
          </button>
        </form>
      </section>
    </div>
  );
}
