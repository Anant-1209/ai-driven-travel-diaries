import { signoutSuccess } from '../redux/user/userSlice';

// When the session cookie expires, any API call returns 401; clear the stored user so the UI
// shows "Sign in" instead of staying logged in with every action silently failing.
export const installSessionGuard = (store) => {
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await nativeFetch(input, init);
    const url = typeof input === 'string' ? input : input?.url || '';
    if (
      res.status === 401 &&
      url.startsWith('/api/') &&
      !url.startsWith('/api/auth/') &&
      store.getState().user.currentUser
    ) {
      store.dispatch(signoutSuccess());
    }
    return res;
  };
};
