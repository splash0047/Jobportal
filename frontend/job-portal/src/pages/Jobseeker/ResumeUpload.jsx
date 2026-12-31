import { useState } from 'react';
import { portal } from '../../redux/portal';
import { openResume } from '../../services/resume';
import { FormError } from '../../components/UI';
import toast from 'react-hot-toast';

export default function ResumeUpload({ user, onSkills }) {
  const [upload, result] = portal.useResumeMutation();
  const [file, setFile] = useState(null);
  const [preparing, prepare] = useState(false);
  const tooBig = file?.size > 5 * 1024 * 1024;
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    let data = new FormData(form);
    if (user.resumeMode === 'pages') {
      prepare(true);
      try {
        data = await (await import('../../services/resumePages')).resumePages(file);
        data.label = form.elements.versionLabel.value;
      } catch (err) {
        toast.error(
          err.message.startsWith('Use a résumé') || err.message.startsWith('The rendered')
            ? err.message
            : 'Unable to read this PDF. Choose an unlocked, valid PDF.',
        );
        return;
      } finally {
        prepare(false);
      }
    }
    const response = await upload(data);
    if (response.data) {
      form.reset();
      setFile(null);
      onSkills(response.data.fileParams?.skills || []);
      toast.success('Résumé saved');
    }
  }
  return (
    <form className="panel pad stack" onSubmit={submit}>
      <h2>Résumé</h2>
      {user.hasResume && (
        <button type="button" className="text" onClick={() => openResume('/resume/mine')}>
          View current PDF
        </button>
      )}
      <p>
        Replacing your résumé only affects future applications. Review any skills extracted from
        your file.
      </p>
      {user.resumeMode === 'pages' && (
        <p>
          Your browser converts up to five pages into a private image-only PDF. Links and selectable
          text are removed. Check the saved copy before applying.
        </p>
      )}
      <label>
        {user.hasResume ? 'Choose a replacement' : 'Choose a PDF'} · 5 MB max
        <input
          type="file"
          name="resume"
          accept=".pdf,application/pdf"
          disabled={preparing || result.isLoading}
          required
          onChange={(e) => {
            setFile(e.target.files[0]);
            result.reset();
          }}
        />
      </label>
      {user.resumeMode === 'pages' && (
        <label>
          Version name (optional)
          <input name="versionLabel" maxLength={60} placeholder="Backend roles" />
        </label>
      )}
      {tooBig && <p className="error">Choose a PDF smaller than 5 MB.</p>}
      <button disabled={preparing || !file || tooBig || result.isLoading} className="btn">
        {preparing ? 'Preparing…' : result.isLoading ? 'Uploading…' : 'Upload résumé'}
      </button>
      <FormError error={result.error} />
      {result.data && !result.data.parsingAvailable && (
        <p role="status">
          PDF saved. Automatic extraction was unavailable. Enter your skills manually.
        </p>
      )}
    </form>
  );
}
