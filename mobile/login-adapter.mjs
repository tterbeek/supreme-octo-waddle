/** Add password sign-in to the Capacitor build's existing login page. */
export function adaptLogin(code) {
  function replace(from, to) {
    if (!code.includes(from)) throw new Error(`Mobile login integration needs updating: ${from}`);
    code = code.replace(from, to);
  }

  replace('  const [otp, setOtp] = useState("");', `  const [otp, setOtp] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [password, setPassword] = useState("");`);
  replace("  return (\n", `  const handlePasswordLogin = async () => {
    if (loading) return;
    const address = email.trim();
    if (!isValidEmail(address)) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const { data: { session }, error } = await supabase.auth.signInWithPassword({ email: address, password });
      if (error || !session) {
        setError("Could not sign in. Check your email and password and try again.");
        return;
      }
      setPassword("");
      onLogin?.(session);
      allowFormNavigation(() => navigate(redirectTo));
    } catch {
      setError("Could not sign in. Check your connection and try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
`);
  replace("dirty={Boolean(email || otp)}", "dirty={Boolean(email || otp || password)}");
  replace('autoComplete="email"', 'autoComplete={showPassword ? "username" : "email"}');
  replace(`            <FormActions><button
              onClick={handleSendOtp}`, `            {showPassword && (
              <div id="login-password-fields">
                <label htmlFor="login-password">Password</label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                  value={password}
                  onChange={event => setPassword(event.target.value)}
                  onKeyDown={event => {
                    if (event.key === "Enter") void handlePasswordLogin();
                  }}
                  className="w-full border border-movenotes-border bg-movenotes-bg text-movenotes-text rounded-lg p-2 mb-4 focus:outline-none focus:ring-2 focus:ring-movenotes-primary"
                />
              </div>
            )}

            <FormActions><button
              type="button"
              onClick={showPassword ? handlePasswordLogin : handleSendOtp}`);
  replace(`              {loading ? "Sending..." : "Send Login Code"}
            </button></FormActions>`, `              {showPassword ? (loading ? "Signing in..." : "Sign in with password") : (loading ? "Sending..." : "Send Login Code")}
            </button>
            <div className="text-center"><button type="button" className="mn-form-cancel text-movenotes-muted"
              disabled={loading} aria-expanded={showPassword} aria-controls={showPassword ? "login-password-fields" : undefined}
              onClick={() => {
                setError(null);
                setPassword("");
                setShowPassword(!showPassword);
              }}>
              {showPassword ? "Use email code instead" : "More sign-in options"}
            </button></div></FormActions>`);
  return code;
}
