import { configureStore, createAction, createListenerMiddleware } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { portal } from './portal';
import API, { readSession, writeSession, syncTabs } from '../services/api';

export const sessionChanged = createAction('session/changed');
const listener = createListenerMiddleware();
listener.startListening({
  actionCreator: sessionChanged,
  effect: ({ payload }, { dispatch }) => {
    writeSession(payload);
    dispatch(portal.util.resetApiState());
  },
});
export const store = configureStore({
  reducer: {
    token: (state = readSession(), action) =>
      sessionChanged.match(action) ? action.payload || null : state,
    [portal.reducerPath]: portal.reducer,
  },
  middleware: (getDefault) => getDefault().prepend(listener.middleware).concat(portal.middleware),
});
setupListeners(store.dispatch);
window.addEventListener('storage', syncTabs);
API.interceptors.response.use(
  (response) => response,
  (error) => {
    const token = store.getState().token;
    if (error.response?.status === 401 && token && error.config.session === token) {
      store.dispatch(sessionChanged(null));
    }
    return Promise.reject(error);
  },
);
