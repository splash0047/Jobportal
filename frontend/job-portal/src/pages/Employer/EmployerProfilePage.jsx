import Security from '../Auth/Security';
import { portal } from '../../redux/portal';
import { Page, FormError } from '../../components/UI';
import toast from 'react-hot-toast';

export default function Company({ user }) {
  const [save, result] = portal.useProfileMutation();
  const org = user.companyProfile || {};
  async function submit(e) {
    e.preventDefault();
    const response = await save(Object.fromEntries(new FormData(e.currentTarget)));
    if (response.data) toast.success('Company updated');
  }
  return (
    <Page narrow title="Company profile" subtitle="These details appear on all your job listings.">
      <form className="panel pad stack" onSubmit={submit}>
        <label>
          Company name
          <input required minLength="2" maxLength="120" name="name" defaultValue={org.name} />
        </label>
        <label>
          Location
          <input name="location" maxLength="120" defaultValue={org.location} />
        </label>
        <label>
          Website
          <input
            name="website"
            type="url"
            placeholder="https://example.com"
            defaultValue={org.website}
          />
        </label>
        <label>
          About the company
          <textarea rows="6" name="description" maxLength="2000" defaultValue={org.description} />
        </label>
        <FormError error={result.error} />
        <button disabled={result.isLoading} className="btn">
          Save company
        </button>
      </form>
      <Security user={user} />
    </Page>
  );
}
