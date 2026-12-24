/** Sound on or off, one value for the whole page, kept in a cookie for the next visit. Off by default. */
export function useSound() {
  // the name it had when only links made a sound, so a choice already made is kept
  const cookie = useCookie<boolean>('hr_hover_sound', {
    default: () => false,
    sameSite: 'lax',
    // seconds (1 year)
    maxAge: 60 * 60 * 24 * 365,
  })
  const enabled = useState<boolean>('sound-on', () => Boolean(cookie.value))

  const setEnabled = (value: boolean) => {
    enabled.value = value
    cookie.value = value
  }

  const toggle = () => setEnabled(!enabled.value)

  /** Read the choice again from the cookie, which a prerendered page was made without. */
  const restore = () => {
    enabled.value = Boolean(cookie.value)
  }

  return {
    enabled,
    setEnabled,
    toggle,
    restore,
  }
}
