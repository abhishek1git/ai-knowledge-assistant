import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import Chat from '../components/Chat.jsx';

/** Public, embeddable page. Authenticated only by the assistant token in the URL. */
export default function AssistantPage() {
  const { assistantToken } = useParams();
  const [org, setOrg] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.publicAssistant(assistantToken).then((r) => setOrg(r.organizationName)).catch((e) => setError(e.message));
  }, [assistantToken]);

  if (error) return <main className="embed-error"><h1>Assistant unavailable</h1><p>{error}</p></main>;
  if (!org) return <p className="center-note">Loading…</p>;
  return <div className="embed"><Chat assistantToken={assistantToken} organizationName={org} standalone /></div>;
}
