import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';
import { store, persistor } from './redux/store.js';
import { Provider } from 'react-redux';
import { PersistGate } from 'redux-persist/integration/react';
import ThemeProvider from './components/ThemeProvider.jsx';
import { SocketProvider } from './context/SocketContext.jsx';
import { HelmetProvider } from 'react-helmet-async';
import { installSessionGuard } from './utils/sessionGuard.js';

installSessionGuard(store);

ReactDOM.createRoot(document.getElementById('root')).render(
  <PersistGate persistor={persistor}>
    <Provider store={store}>
      <ThemeProvider>
        <SocketProvider>
          <HelmetProvider>
            <App />
          </HelmetProvider>
        </SocketProvider>
      </ThemeProvider>
    </Provider>
  </PersistGate>
);
