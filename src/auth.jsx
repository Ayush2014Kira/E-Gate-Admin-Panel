import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { App } from "antd";
import api, { AUTH_EXPIRED_EVENT } from "./api";

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const { message } = App.useApp();
  // undefined = still asking the backend whether the login cookie is valid, null = logged out
  const [admin, setAdmin] = useState(undefined);

  useEffect(() => {
    api.me().then(setAdmin).catch(() => setAdmin(null));
  }, []);

  useEffect(() => {
    const onExpired = (event) => {
      setAdmin(null);
      if (event.detail) message.warning(event.detail);
    };
    window.addEventListener(AUTH_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(AUTH_EXPIRED_EVENT, onExpired);
  }, [message]);

  const login = useCallback(async (email, password) => {
    const { admin: loggedIn } = await api.login(email, password);
    setAdmin(loggedIn);
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // already logged out / server unreachable: the panel still forgets the admin
    }
    setAdmin(null);
  }, []);

  return <AuthContext.Provider value={{ admin, login, logout }}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
