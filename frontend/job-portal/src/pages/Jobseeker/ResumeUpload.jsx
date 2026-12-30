import { useState } from 'react';
import { portal } from '../../redux/portal';
import { openResume } from '../../services/resume';
import { FormError } from '../../components/UI';
import toast from 'react-hot-toast';

export default function ResumeUpload({ user, onSkills }) {
  const [upload, result] = portal.useResumeMutation();
  const [file, setFile] = useState(null);
  const tooBig = file?.size > 5 * 1024 * 1024;
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const response = await upload(new FormData(form));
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
        Replacing your résumé only affects future applications. Review any skills extracted from your
        file.
      </p>
      <label>
        {user.hasResume ? 'Choose a replacement' : 'Choose a PDF'} · 5 MB max
        <input
          type="file"
          name="resume"
          accept=".pdf,application/pdf"
          disabled={result.isLoading}
          required
          onChange={(e) => {
            setFile(e.target.files[0]);
            result.reset();
          }}
        />
      </label>
      {tooBig && <p className="error">Choose a PDF smaller than 5 MB.</p>}
      <button disabled={!file || tooBig || result.isLoading} className="btn">
        {result.isLoading ? 'Uploading…' : 'Upload résumé'}
      </button>
      <FormError error={result.error} />
      {result.data && !result.data.parsingAvailable && (
        <p role="status">PDF saved. Automatic extraction was unavailable. Enter your skills manually.</p>
      )}
    </form>
  );
}
