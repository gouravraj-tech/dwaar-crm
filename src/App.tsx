import { Route, Routes } from 'react-router-dom';
import { Shell } from '@/app/Shell';
import Login from '@/features/auth/Login';
import { ProtectedRoute } from '@/features/auth/ProtectedRoute';
import { ThemeProvider } from '@/lib/theme';

function App() {
  return (
    <ThemeProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<ProtectedRoute />}>
          <Route path="/*" element={<Shell />} />
        </Route>
      </Routes>
    </ThemeProvider>
  );
}

export default App;
