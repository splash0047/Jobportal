import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { portal } from '../../redux/portal';
import { types, list } from '../../services/format';
import { Page, FormError } from '../../components/UI';
import { Meta } from '../Jobseeker/Components/JobCard';

export default function Post({ user }) {
  const navigate = useNavigate();
  const [publish, result] = portal.usePublishMutation();
  const [preview, setPreview] = useState(null);
  const company = user.companyProfile?.name;
  async function submit(e) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    data.skillsRequired = list(data.skills);
    delete data.skills;
    if (
      !data.skillsRequired.length ||
      data.skillsRequired.length > 40 ||
      data.skillsRequired.some((s) => s.length > 80)
    )
      return toast.error('Add 1–40 skills, up to 80 characters each.');
    if (!preview) {
      setPreview(data);
      window.scrollTo(0, 0);
      return;
    }
    const response = await publish(preview);
    if (response.data) {
      toast.success('Job published');
      navigate('/manage-jobs');
    }
  }
  return (
    <Page
      narrow
      title={preview ? 'Review listing' : 'Post a job'}
      subtitle={company || 'Your name will appear as the employer until you add a company.'}
    >
      <form onSubmit={submit} className="panel pad stack">
        <div className="stack" hidden={!!preview}>
          {!company && (
            <Link className="text" to="/company-profile">
              Add a company first
            </Link>
          )}
          <label>
            Job title
            <input required name="title" minLength="2" maxLength="150" />
          </label>
          <div className="pair">
            <label>
              Location
              <input required name="location" placeholder="Pune, hybrid" maxLength="150" />
            </label>
            <label>
              Job type
              <select name="type">
                {types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Salary or stipend (optional)
            <input name="salary" placeholder="₹25,000 per month" maxLength="100" />
          </label>
          <label>
            Required skills, separated by commas
            <input name="skills" required placeholder="React, TypeScript, Git" />
          </label>
          <label>
            Job description
            <textarea
              name="description"
              required
              rows={7}
              minLength="10"
              maxLength="10000"
              placeholder="Describe the work, requirements and hiring process."
            />
          </label>
        </div>
        {preview && (
          <>
            <h2>{preview.title}</h2>
            <p>{company || user.name}</p>
            <Meta job={preview} />
            <div className="chips">
              {preview.skillsRequired.map((s, i) => (
                <span key={i} className="tag">
                  {s}
                </span>
              ))}
            </div>
            <p className="prose">{preview.description}</p>
          </>
        )}
        <FormError error={result.error} />
        <div className="row">
          <button className="btn" disabled={result.isLoading}>
            {preview ? 'Publish job' : 'Preview listing'}
          </button>
          {preview && (
            <button
              type="button"
              disabled={result.isLoading}
              className="btn secondary"
              onClick={() => setPreview(null)}
            >
              Edit details
            </button>
          )}
        </div>
      </form>
    </Page>
  );
}
