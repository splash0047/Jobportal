import { useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import { Send, X } from 'lucide-react';
import { io } from 'socket.io-client';
import API, { cookieMode } from '../services/api';

const poll = import.meta.env.VITE_CHAT_TRANSPORT === 'http';
const origin = new URL(API.defaults.baseURL, window.location.href).origin;
function merge(messages, more) {
  return [...new Map([...messages, ...more].map((m) => [m._id, m])).values()].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
}

export default function ChatWindow({ peer, user, close }) {
  const token = useSelector((s) => s.token);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [connected, setConnected] = useState(false);
  const [failure, setFailure] = useState('');
  const [attempt, retry] = useState(0);
  const socket = useRef(),
    feed = useRef(),
    dialog = useRef();
  useEffect(() => {
    const box = dialog.current;
    box.showModal();
    return () => box.close();
  }, []);
  useEffect(() => {
    if (poll) {
      const controller = new AbortController();
      let timer;
      async function load() {
        try {
          if (!document.hidden) {
            const response = await API.get('/chat/' + peer._id, { signal: controller.signal });
            setMessages((existing) => merge(existing, response.data));
            setConnected(true);
            setFailure('');
          }
        } catch {
          if (!controller.signal.aborted) setFailure('History unavailable.');
        } finally {
          if (!controller.signal.aborted) timer = setTimeout(load, 5000);
        }
      }
      load();
      return () => {
        controller.abort();
        clearTimeout(timer);
      };
    }
    const client = io(origin, cookieMode ? { withCredentials: true } : { auth: { token } });
    socket.current = client;
    const controller = new AbortController();
    client.on('connect', async () => {
      setConnected(true);
      setFailure('');
      try {
        const { data } = await API.get('/chat/' + peer._id, { signal: controller.signal });
        setMessages((existing) => merge(existing, data));
      } catch {
        if (!controller.signal.aborted) setFailure('History unavailable.');
      }
    });
    client.on('disconnect', () => setConnected(false));
    client.on('connect_error', () => setFailure('Chat unavailable.'));
    client.on('receive_message', (message) => {
      if ([message.senderId, message.receiverId].includes(peer._id))
        setMessages((existing) => merge(existing, [message]));
    });
    return () => {
      controller.abort();
      client.removeAllListeners();
      client.disconnect();
    };
  }, [token, peer._id, attempt]);
  useEffect(() => {
    feed.current.scrollTop = feed.current.scrollHeight;
  }, [messages]);
  async function send(e) {
    e.preventDefault();
    if (!draft.trim() || !connected || sending) return;
    if (poll) {
      setSending(true);
      try {
        const response = await API.post('/chat/' + peer._id, { message: draft });
        setMessages((existing) => merge(existing, [response.data]));
        setDraft('');
        setFailure('');
      } catch {
        setFailure('Delivery unconfirmed. Check history before resending.');
      } finally {
        setSending(false);
      }
      return;
    }
    if (!socket.current?.connected) return;
    setSending(true);
    socket.current
      .timeout(10000)
      .emit('send_message', { receiverId: peer._id, message: draft }, (error, response) => {
        setSending(false);
        if (error || !response?.ok)
          setFailure(response?.error || 'Delivery unconfirmed. Check history before resending.');
        else setDraft('');
      });
  }
  return (
    <dialog
      className="panel chat"
      ref={dialog}
      onCancel={close}
      aria-label={'Chat with ' + peer.name}
    >
      <div className="spread">
        <h2>{peer.name}</h2>
        <button className="icon" aria-label="Close chat" onClick={close}>
          <X />
        </button>
      </div>
      <div className="feed" ref={feed} role="log">
        {messages.map((m) => (
          <div className={m.senderId === user._id ? 'mine' : 'theirs'} key={m._id}>
            {m.message}
            <small>{new Date(m.createdAt).toLocaleString()}</small>
          </div>
        ))}
      </div>
      {(!connected || failure) && (
        <p role="status">
          {failure || 'Connecting…'}{' '}
          <button
            type="button"
            className="text"
            disabled={sending}
            onClick={() => retry((n) => n + 1)}
          >
            Reconnect
          </button>
        </p>
      )}
      <form onSubmit={send} className="row">
        <input
          aria-label="Message"
          placeholder="Write a message"
          maxLength={2000}
          value={draft}
          readOnly={sending}
          onChange={(e) => setDraft(e.target.value)}
        />
        <button aria-label="Send" className="btn" disabled={!draft.trim() || !connected || sending}>
          <Send />
        </button>
      </form>
    </dialog>
  );
}
