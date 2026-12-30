# Job Portal interview preparation

Use these answers only for parts you personally implemented. Point an interviewer to the relevant code and explain what you changed yourself. The current behavior is described in the root README and API reference.

## Explain the project in one minute

“WorkFlow is a React, Express and MongoDB job portal with candidate and recruiter workflows. Candidates can upload a PDF resume, apply and track applications. Recruiters post jobs and review applicants. A separate FastAPI service extracts PDF text and detects contact details and known skills with regex and a fixed dictionary. Socket.io supports messages between candidates and recruiters linked by an application. The matching score is the fraction of required job skills found in the candidate's profile, not an ML prediction.”

## Likely questions

**Why split Express and FastAPI?** Python's PDFMiner was convenient for PDF text extraction; Express handles the main API and sockets. The cost is an extra service hop and deployment configuration. The current upload request waits for extraction up to 12 seconds, so a queue would be suitable for larger workloads.

**How are passwords stored?** The Mongoose `User` save hook hashes changed passwords with bcrypt. Login compares the submitted password against the hash. Explain the password save hook and why it must return early if a password was not modified.

**What happens after a refresh?** A local account marker triggers /api/auth/me. The browser sends an HttpOnly cookie by default. The API validates the JWT and checks the user before protected routes render.

**Can one recruiter inspect another recruiter's applicants?** The route checks `Job.findOne({ _id: jobId, recruiterId: req.user._id })` before querying applications. Updating status also compares the stored recruiter ID with the authenticated user.

**Can a socket claim somebody else's ID?** No. The server verifies the JWT during the handshake, joins the room for the authenticated ID, and derives `senderId` from the socket user. It also checks that sender and recipient are linked by an application before saving or emitting.

**Can two concurrent requests create duplicate applications?** A unique MongoDB index on `(jobId, candidateId)` closes the race. MongoDB returns duplicate key error `11000`, translated to HTTP 409. Existing duplicates must be resolved before that index can build on an existing database.

**How does job matching work?** Each required skill is compared case-insensitively with profile skills. The percentage is matches divided by the number of required skills. It is exact overlap and cannot infer synonymous skills or experience quality.

**Is the parser an AI model?** No. PDFMiner extracts text, regular expressions find email/phone, and a fixed skill dictionary finds known terms. The service boundary can support richer methods later, but the current ranking and parsing are deterministic.

**What if the parser fails?** The backend stores the PDF in Cloudinary first. It then calls the parser with a timeout and shared service token. If extraction fails, the API responds with a private resume availability flag, `fileParams: null` and `parsingAvailable: false`. A Cloudinary failure still fails the upload.

**How are uploads protected?** The API and parser check PDF metadata, signature and size. Production requires a successful ClamAV scan. Authenticated Cloudinary uploads use short-lived signed downloads after authorization.

**What do tests cover?** MongoDB tests exercise concurrent applications, job ownership, status conflicts and closure. The browser test uses two accounts and simulated Cloudinary storage. Python tests cover parser boundaries and cleanup.

**What would you improve next?** Verify employer identity, define retention rules and measure search performance. Add paging to applicant lists and chat history as usage grows.
