import { createSlice } from '@reduxjs/toolkit';

const COLLAPSE_KEY = 'sp.sidebarCollapsed';

interface UiState {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
}

const initialState: UiState = {
  sidebarCollapsed: typeof localStorage !== 'undefined' && localStorage.getItem(COLLAPSE_KEY) === '1',
  mobileNavOpen: false,
};

const uiSlice = createSlice({
  name: 'ui',
  initialState,
  reducers: {
    toggleSidebar(s) {
      s.sidebarCollapsed = !s.sidebarCollapsed;
      localStorage.setItem(COLLAPSE_KEY, s.sidebarCollapsed ? '1' : '0');
    },
    setMobileNav(s, a: { payload: boolean }) {
      s.mobileNavOpen = a.payload;
    },
  },
});

export const { toggleSidebar, setMobileNav } = uiSlice.actions;
export default uiSlice.reducer;
