import { useState } from 'react';
import { portal } from '../../redux/portal';
import { FormError } from '../../components/UI';
import toast from 'react-hot-toast';
export default function PushAlerts() {
  const { currentData: data } = portal.usePushQuery();
  const [change, state] = portal.useSetPushMutation();
  const [working, setWorking] = useState(false);
  if (
    !data?.publicKey ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  )
    return null;
  async function subscribe(e) {
    e.preventDefault();
    const priority = e.currentTarget.elements.priority.checked;
    setWorking(true);
    try {
      if ((await Notification.requestPermission()) !== 'granted') {
        toast.error('Notifications are blocked in this browser.');
        return;
      }
      const reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const subscription = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: data.publicKey,
      });
      await change({ priority, subscription: subscription.toJSON() }).unwrap();
      toast.success('Browser notifications enabled');
    } catch {
      toast.error('Could not enable push notifications in this browser.');
    } finally {
      setWorking(false);
    }
  }
  async function stop() {
    const result = await change(null);
    if (!result.error) {
      toast.success('Notifications stopped');
      const registration = await navigator.serviceWorker.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      await subscription?.unsubscribe();
    }
  }
  return (
    <section className="panel pad stack email-preferences">
      <h2>Browser notifications</h2>
      <p>
        Send a count of new matches to one browser, even when WorkFlow is closed. Only enable this
        on a private device.
      </p>
      {data.enabled ? (
        <div className="spread">
          <strong>
            {data.priority ? 'Early roles and deadlines' : 'All followed searches'} · On
          </strong>
          <button className="text" disabled={state.isLoading} onClick={stop}>
            Turn off notifications
          </button>
        </div>
      ) : (
        <form className="stack" onSubmit={subscribe}>
          <label className="row">
            <input type="checkbox" name="priority" />
            Only early-career roles or new matches closing within three days
          </label>
          <button className="btn secondary" disabled={working}>
            Enable notifications
          </button>
        </form>
      )}
      <FormError error={state.error} />
    </section>
  );
}
