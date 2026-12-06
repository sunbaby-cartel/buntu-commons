import { useTheme, type ThemePreference } from "./theme";

export function ThemeSelector() {
  const { preference, setPreference } = useTheme();

  return (
    <div className="theme-control">
      <label htmlFor="theme-preference">Appearance</label>

      <select
        id="theme-preference"
        aria-label="Theme preference"
        value={preference}
        onChange={(event) =>
          setPreference(event.target.value as ThemePreference)
        }
      >
        <option value="system">System default</option>
        <option value="light">Light mode</option>
        <option value="dark">Dark mode</option>
      </select>
    </div>
  );
}
