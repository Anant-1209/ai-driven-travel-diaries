import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import DashSidebar from '../components/DashSidebar';
import DashProfile from '../components/DashProfile';
import DashPosts from '../components/DashPosts';
import DashUsers from '../components/DashUsers';
import DashComments from '../components/DashComments';
import DashboardComp from '../components/DashboardComp';
import DashSavedPosts from '../components/DashSavedPosts';
import DashTrips from '../components/DashTrips';
import DashPartners from '../components/DashPartners';
import DashPassport from '../components/DashPassport';
import DashNewsletter from '../components/DashNewsletter';

export default function Dashboard() {
  const location = useLocation();
  const { currentUser } = useSelector((state) => state.user);
  const [tab, setTab] = useState('');
  useEffect(() => {
    const urlParams = new URLSearchParams(location.search);
    const tabFromUrl = urlParams.get('tab');
    setTab(tabFromUrl || (currentUser?.isAdmin ? 'dash' : 'profile'));
  }, [currentUser?.isAdmin, location.search]);
  return (
    <div className='min-h-screen flex flex-col md:flex-row'>
      <div className='md:w-56'>
        {/* Sidebar */}
        <DashSidebar />
      </div>
      {/* profile... */}
      {tab === 'profile' && <DashProfile />}
      {/* posts... */}
      {tab === 'posts' && <DashPosts />}
      {/* users */}
      {tab === 'users' && <DashUsers />}
      {/* comments  */}
      {tab === 'comments' && <DashComments />}
      {/* dashboard comp */}
      {tab === 'dash' && <DashboardComp />}
      {/* saved posts */}
      {tab === 'saved' && <DashSavedPosts />}
      {tab === 'trips' && <DashTrips />}
      {tab === 'partners' && <DashPartners />}
      {tab === 'passport' && <DashPassport />}
      {tab === 'newsletter' && <DashNewsletter />}
    </div>
  );
}
