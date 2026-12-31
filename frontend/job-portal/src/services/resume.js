import API from './api';
import toast from 'react-hot-toast';

export const openResume = async (path) => {
  const tab = window.open('', '_blank');
  if (!tab) return toast.error('Allow pop-ups to view this resume');
  tab.opener = null;
  try {
    const { data } = await API.get(path);
    if (data.pdf) {
      const bytes = Uint8Array.from(atob(data.pdf), (c) => c.charCodeAt(0));
      const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      tab.location.replace(url);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } else tab.location.replace(data.url);
  } catch (error) {
    tab.close();
    toast.error(error.response?.data?.message || 'Could not open resume');
  }
};
