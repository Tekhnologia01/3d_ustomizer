import { useState } from 'react';
import { getApiUrl } from '../utils/apiConfig';
import { customerApiFetch, saveCustomerSession, type CustomerSession } from '../utils/customerAuth';

interface Props {
  productId: number;
  embedToken: string;
  onAuthenticated: (session: CustomerSession) => void;
  onClose?: () => void;
  required?: boolean;
}

export default function CustomerAuthModal({ productId, embedToken, onAuthenticated, onClose, required = false }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setSubmitting(true);

    try {
      const endpoint = mode === 'login' ? 'login' : 'register';
      const response = await fetch(
        getApiUrl(`/api/embed/products/${productId}/customer/${endpoint}/`),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            embed_token: embedToken,
            email,
            password,
            ...(mode === 'register' ? { name } : {}),
          }),
        }
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || data.detail || 'Could not sign in. Please try again.');

      const session: CustomerSession = {
        access: data.access,
        refresh: data.refresh,
        email: data.email,
        name: data.name,
      };
      saveCustomerSession(session);
      onAuthenticated(session);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Could not sign in. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={`customer-auth-backdrop${required ? ' customer-auth-backdrop--page' : ''}`} role="presentation" onMouseDown={event => {
      if (!required && event.target === event.currentTarget && !submitting) onClose?.();
    }}>
      <section className="customer-auth-card" role="dialog" aria-modal="true" aria-labelledby="customer-auth-title">
        {!required && (
          <button className="customer-auth-close" type="button" onClick={onClose} aria-label="Close sign in">×</button>
        )}
        <span className="customer-auth-eyebrow">YOUR DESIGN, YOUR ACCOUNT</span>
        <h2 id="customer-auth-title">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
        <p className="customer-auth-description">
          {required
            ? 'Sign in to open the customizer, save your design, and keep your video requests linked to you.'
            : 'Sign in to save your design and keep your video requests linked to you.'}
        </p>

        {error && <div className="customer-auth-error" role="alert">{error}</div>}

        <form onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label className="customer-auth-field">
              <span>Name</span>
              <input
                autoComplete="name"
                maxLength={150}
                value={name}
                onChange={event => setName(event.target.value)}
                required
              />
            </label>
          )}
          <label className="customer-auth-field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              required
            />
          </label>
          <label className="customer-auth-field">
            <span>Password</span>
            <input
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={mode === 'register' ? 8 : undefined}
              value={password}
              onChange={event => setPassword(event.target.value)}
              required
            />
          </label>
          <button className="customer-auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <p className="customer-auth-switch">
          {mode === 'login' ? 'New here?' : 'Already have an account?'}{' '}
          <button
            type="button"
            disabled={submitting}
            onClick={() => {
              setError('');
              setMode(mode === 'login' ? 'register' : 'login');
            }}
          >
            {mode === 'login' ? 'Create an account' : 'Sign in'}
          </button>
        </p>
        <p className="customer-auth-privacy">Your account is associated with this storefront.</p>
      </section>
    </div>
  );
}
