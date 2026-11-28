import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className='min-h-[60vh] flex flex-col items-center justify-center text-center px-4'>
      <p className='text-6xl font-extrabold text-teal-600 mb-4'>404</p>
      <h1 className='text-2xl font-bold text-slate-900 dark:text-white mb-2'>This page took a wrong turn</h1>
      <p className='text-slate-500 mb-6'>The page you are looking for doesn&apos;t exist or has moved.</p>
      <Link to='/' className='px-5 py-2.5 rounded-full bg-teal-600 text-white font-semibold hover:bg-teal-700'>
        Back to home
      </Link>
    </div>
  );
}
