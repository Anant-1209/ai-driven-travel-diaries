import { Alert, Button, Label, Spinner, TextInput } from 'flowbite-react';
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState(searchParams.get('email') || '');
  const [code, setCode] = useState('');
  const [message, setMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const navigate = useNavigate();

  const handleVerify = async (event) => {
    event.preventDefault();
    setLoading(true);
    setMessage('');
    setErrorMessage('');
    try {
      const response = await fetch('/api/auth/verify-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), code: code.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.message || 'We could not verify this code.');
        return;
      }
      navigate('/sign-in?verified=1');
    } catch (error) {
      setErrorMessage(error.message || 'We could not verify this code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setMessage('');
    setErrorMessage('');
    try {
      const response = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(data.message || 'We could not send a new verification code.');
        return;
      }
      setMessage(data.message);
    } catch (error) {
      setErrorMessage(error.message || 'We could not send a new verification code.');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className='min-h-screen mt-20'>
      <div className='flex p-3 max-w-xl mx-auto flex-col gap-5'>
        <div>
          <Link to='/' className='font-bold dark:text-white text-4xl'>
            <span className='text-slate-800 dark:text-white'>
              Travel<span className='text-teal-600'>Diaries</span>
            </span>
          </Link>
          <h1 className='text-2xl font-semibold mt-5'>Verify your email</h1>
          <p className='text-sm mt-2 text-gray-600 dark:text-gray-300'>
            Enter the 6-digit code we sent to your email address. It expires in 10 minutes.
          </p>
        </div>
        <form className='flex flex-col gap-4' onSubmit={handleVerify}>
          <div>
            <Label htmlFor='email' value='Your email' />
            <TextInput
              id='email'
              type='email'
              required
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
          <div>
            <Label htmlFor='code' value='Verification code' />
            <TextInput
              id='code'
              type='text'
              inputMode='numeric'
              autoComplete='one-time-code'
              placeholder='123456'
              maxLength={6}
              required
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
            />
          </div>
          <Button type='submit' disabled={loading || !email || code.length !== 6}>
            {loading ? <><Spinner size='sm' /><span className='pl-3'>Verifying...</span></> : 'Verify email'}
          </Button>
          <Button type='button' color='light' disabled={resending || !email} onClick={handleResend}>
            {resending ? 'Sending...' : 'Send a new code'}
          </Button>
        </form>
        {message && <Alert color='success'>{message}</Alert>}
        {errorMessage && <Alert color='failure'>{errorMessage}</Alert>}
        <Link to='/sign-in' className='text-sm text-blue-600 hover:underline'>
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
