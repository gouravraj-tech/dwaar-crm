import { Shell } from '@/app/Shell';
import { ThemeProvider } from '@/lib/theme';

function App() {
  return (
    <ThemeProvider>
      <Shell />
    </ThemeProvider>
  );
}

export default App;
