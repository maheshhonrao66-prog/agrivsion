import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, AlertCircle, Loader2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AuthShell from '../../components/AuthShell';

export default function Register() {
  const navigate = useNavigate();
  const { register } = useAuth();
  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
    preferred_language: 'en',
  });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const set = (key) => (e) => setFormData({ ...formData, [key]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);
    try {
      await register(formData);
      navigate('/');
    } catch (err) {
      setError(err.message || 'Registration failed. Please check your details.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="It takes a minute. You can add your farm, soil test and crop next."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-forest-700 dark:text-forest-300 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      {error && (
        <div role="alert" className="mb-5 p-3.5 bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 text-sm rounded-xl flex items-center gap-2.5 animate-fade-up">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="reg-name" className="field-label">Full name</label>
          <input
            id="reg-name"
            type="text"
            required
            minLength={2}
            autoComplete="name"
            value={formData.full_name}
            onChange={set('full_name')}
            placeholder="Your name"
            className="field-input !py-3"
          />
        </div>

        <div>
          <label htmlFor="reg-email" className="field-label">Email address</label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            value={formData.email}
            onChange={set('email')}
            placeholder="you@example.com"
            className="field-input !py-3"
          />
        </div>

        <div>
          <label htmlFor="reg-password" className="field-label">Password</label>
          <input
            id="reg-password"
            type="password"
            required
            minLength={8}
            autoComplete="new-password"
            value={formData.password}
            onChange={set('password')}
            placeholder="At least 8 characters"
            className="field-input !py-3"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="reg-phone" className="field-label">
              Phone <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <input
              id="reg-phone"
              type="tel"
              autoComplete="tel"
              value={formData.phone}
              onChange={set('phone')}
              placeholder="+91"
              className="field-input !py-3"
            />
          </div>
          <div>
            <label htmlFor="reg-lang" className="field-label">Language</label>
            <select id="reg-lang" value={formData.preferred_language} onChange={set('preferred_language')} className="field-input !py-3">
              <option value="en">English</option>
              <option value="hi">हिंदी (Hindi)</option>
              <option value="mr">मराठी (Marathi)</option>
            </select>
          </div>
        </div>

        <button type="submit" disabled={isLoading} className="btn-primary w-full !py-3 !mt-6">
          {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
          <span>{isLoading ? 'Creating account...' : 'Create account'}</span>
        </button>
      </form>
    </AuthShell>
  );
}
