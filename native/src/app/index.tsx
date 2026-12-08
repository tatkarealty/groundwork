import { Redirect } from 'expo-router';
// Opening the app lands on People (sign-in first when signed out).
export default function Index() { return <Redirect href="/people" />; }
