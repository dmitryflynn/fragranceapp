import { Redirect } from 'expo-router';

// Stable web resource for Google Play's account-deletion URL and for links
// outside the app. Profile owns the authenticated confirmation flow.
export default function DeleteAccountRoute() {
  return <Redirect href="/profile?delete=1" />;
}
