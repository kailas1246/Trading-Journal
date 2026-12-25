import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, registerAuthFailureHandler, setAccessToken } from '../services/api.js';
import { useTheme } from './ThemeContext.jsx';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const { setTheme } = useTheme();

  const clearSession = useCallback(() => {
    setAccessToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    registerAuthFailureHandler(clearSession);
  }, [clearSession]);

  // Attempt silent session restore using httpOnly refresh cookie on initial load
  useEffect(() => {
    let mounted = true;
    const bootstrap = async () => {
      try {
        const res = await api.post('/auth/refresh');
        if (!mounted) return;
        setAccessToken(res.data.accessToken);
        setUser(res.data.user);
        if (res.data.user?.preferences?.theme) {
          setTheme(res.data.user.preferences.theme);
        }
      } catch {
        if (mounted) clearSession();
      } finally {
        if (mounted) setLoading(false);
      }
    };
    bootstrap();
    return () => {
      mounted = false;
    };
  }, [clearSession, setTheme]);

  const login = async ({ email, password }) => {
    const res = await api.post('/auth/login', { email, password });
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    if (res.data.user?.preferences?.theme) {
      setTheme(res.data.user.preferences.theme);
    }
    return res.data.user;
  };

  const register = async ({ name, email, password }) => {
    const res = await api.post('/auth/register', { name, email, password });
    setAccessToken(res.data.accessToken);
    setUser(res.data.user);
    return res.data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Ignore network errors on logout
    } finally {
      clearSession();
    }
  };

  const regenerateSyncKey = async () => {
    const res = await api.post('/auth/sync-key/regenerate');
    setUser((prev) => (prev ? { ...prev, syncApiKey: res.data.syncApiKey } : prev));
    return res.data.syncApiKey;
  };

  const updatePreferences = async (prefs) => {
    const res = await api.patch('/auth/preferences', prefs);
    setUser(res.data.user);
    if (prefs.theme) setTheme(prefs.theme);
    return res.data.user;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isAuthenticated: Boolean(user),
        login,
        register,
        logout,
        regenerateSyncKey,
        updatePreferences,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within an AuthProvider');
  return ctx;
};
