import { createAsyncThunk, createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { refreshAccessToken, tokenStore } from '@/services/api';
import { authApi } from '@/services/crm';
import type { MeResponse } from '@/types';
import { setDefaultCurrency } from '@/utils/format';

/** Loads the profile and makes its currency the default for every amount on screen. */
const loadMe = async () => {
  const me = await authApi.me();
  setDefaultCurrency(me.organization?.settings?.currency);
  return me;
};

export type AuthStatus = 'idle' | 'loading' | 'authenticated' | 'unauthenticated';

export interface AuthState {
  status: AuthStatus;
  session: MeResponse | null;
}

const initialState: AuthState = { status: 'idle', session: null };

/** On app start: try the refresh cookie to restore the session (auth persistence). */
export const bootstrapSession = createAsyncThunk('auth/bootstrap', async () => {
  const token = await refreshAccessToken();
  if (!token) return null;
  return loadMe();
});

/** After login/register/accept-invite: store the token, then load the profile. */
export const startSession = createAsyncThunk('auth/start', async (accessToken: string) => {
  tokenStore.set(accessToken);
  return loadMe();
});

export const reloadSession = createAsyncThunk('auth/reload', loadMe);

export const logout = createAsyncThunk('auth/logout', async () => {
  try {
    await authApi.logout();
  } finally {
    tokenStore.set(null);
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    sessionLost(state) {
      state.status = 'unauthenticated';
      state.session = null;
    },
    patchUser(state, action: PayloadAction<Partial<MeResponse['user']>>) {
      if (state.session) state.session.user = { ...state.session.user, ...action.payload };
    },
  },
  extraReducers: (b) => {
    b.addCase(bootstrapSession.pending, (s) => {
      s.status = 'loading';
    })
      .addCase(bootstrapSession.fulfilled, (s, a) => {
        s.session = a.payload;
        s.status = a.payload ? 'authenticated' : 'unauthenticated';
      })
      .addCase(bootstrapSession.rejected, (s) => {
        s.session = null;
        s.status = 'unauthenticated';
      })
      .addCase(startSession.fulfilled, (s, a) => {
        s.session = a.payload;
        s.status = 'authenticated';
      })
      .addCase(reloadSession.fulfilled, (s, a) => {
        s.session = a.payload;
      })
      .addCase(logout.fulfilled, (s) => {
        s.session = null;
        s.status = 'unauthenticated';
      })
      .addCase(logout.rejected, (s) => {
        s.session = null;
        s.status = 'unauthenticated';
      });
  },
});

export const { sessionLost, patchUser } = authSlice.actions;
export default authSlice.reducer;
