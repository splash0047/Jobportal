import { Preferences } from './Fit';
import { Versions } from './ResumeReview';
import Security from '../Auth/Security';
import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import toast from 'react-hot-toast';
import { portal } from '../../redux/portal';
import { list } from '../../services/format';
import { Page, FormError } from '../../components/UI';
import ResumeUpload from './ResumeUpload';

export default function Profile({ user }) {
  const [skills, setSkills] = useState(user.profile?.skills?.join(', ') || '');
  const [save, result] = portal.useProfileMutation();
  const { state } = useLocation();
  async function submit(e) {
    e.preventDefault();
    const preferences = {};
    for (const field of e.currentTarget.elements) {
      if (!field.name || field.name === 'bio' || field.value === '') continue;
      preferences[field.name] = field.type === 'number' ? field.valueAsNumber : field.value;
    }
    const response = await save({
      preferences,
      bio: e.currentTarget.elements.bio.value,
      skills: list(skills),
    });
    if (response.data) {
      setSkills(response.data.profile.skills.join(', '));
      toast.success('Profile saved');
    }
  }
  function merge(newSkills) {
    const entries = list(skills);
    for (const s of newSkills)
      if (!entries.some((e) => e.toLowerCase() === s.toLowerCase())) entries.push(s);
    setSkills(entries.slice(0, 60).join(', '));
  }
  return (
    <Page
      title={user.name}
      subtitle={user.email}
      action={
        state?.from && (
          <Link className="btn secondary" to={state.from} state={{ back: state.back }}>
            Return to job
          </Link>
        )
      }
    >
      <div className="columns">
        <form onSubmit={submit} className="panel pad stack">
          <h2>Candidate profile</h2>
          <label>
            About you
            <textarea rows="5" name="bio" defaultValue={user.profile?.bio} maxLength={1000} />
          </label>
          <label>
            Skills
            <textarea
              rows="4"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
              placeholder="C++, React, SQL"
            />
          </label>
          <p>
            Separate up to 60 skills with commas. Matches use the skills you save here, ignoring
            letter case.
          </p>
          <Preferences prefs={user.preferences} />
          <FormError error={result.error} />
          <button className="btn" disabled={result.isLoading || list(skills).length > 60}>
            Save profile
          </button>
        </form>
        {user.resumeEnabled === false ? (
          <p className="panel pad">
            Résumé storage is disabled. You can still save jobs and apply on employer sites.
          </p>
        ) : (
          <ResumeUpload user={user} onSkills={merge} />
        )}
      </div>
      {user.resumeMode === 'pages' && user.hasResume && <Versions />}
      <Security user={user} />
    </Page>
  );
}
