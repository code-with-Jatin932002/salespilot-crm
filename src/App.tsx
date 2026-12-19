import { useEffect } from 'react';
import { Toaster } from 'react-hot-toast';
import { tokenStore } from '@/services/api';
import { useAppDispatch } from '@/store';
import { bootstrapSession, sessionLost } from '@/store/authSlice';
import { AppRoutes } from '@/routes/AppRoutes';

export default function App() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    // If a refresh fails mid-session (expired / revoked), drop to the login page.
    tokenStore.onAuthLost(() => dispatch(sessionLost()));
    void dispatch(bootstrapSession());
  }, [dispatch]);

  return (
    <>
      <AppRoutes />
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 3500,
          style: { fontSize: 13, borderRadius: 10, border: '1px solid #e6e8ec', boxShadow: '0 12px 32px -8px rgb(16 24 40 / 0.18)' },
          success: { iconTheme: { primary: '#10b981', secondary: '#fff' } },
        }}
      />
    </>
  );
}
