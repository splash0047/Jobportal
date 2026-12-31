// The free deployment accepts pixels only. It never receives a user PDF,
// link, font, JavaScript, file attachment or arbitrary PDF object.
const { inflate, deflate } = require('node:zlib');
const { promisify } = require('node:util');
const {
  PDFDocument,
  PDFName,
  drawObject,
  pushGraphicsState,
  popGraphicsState,
  scale,
} = require('pdf-lib');
const Resume = require('../models/Resume');
const User = require('../models/User');
const Application = require('../models/Application');
const { uniqueSkills } = require('../utils/skills');
const invalid = () =>
  Object.assign(new Error('Use a smaller PDF with up to five pages.'), { status: 400 });

async function flatten(pages) {
  if (!Array.isArray(pages) || !pages.length || pages.length > 5) throw invalid();
  const doc = await PDFDocument.create();
  let total = 0;
  for (const item of pages) {
    const { width, height, pixels } = item || {};
    if (
      ![width, height].every((n) => Number.isInteger(n) && n >= 64 && n <= 1700) ||
      width * height > 2300000 ||
      typeof pixels !== 'string' ||
      pixels.length > 2800000
    )
      throw invalid();
    const size = width * height * 3;
    let raw;
    try {
      raw = await promisify(inflate)(Buffer.from(pixels, 'base64'), { maxOutputLength: size });
    } catch {
      throw invalid();
    }
    if (raw.length !== size) throw invalid();
    const compressed = await promisify(deflate)(raw);
    total += compressed.length;
    if (total > 2 * 1024 * 1024) throw invalid();
    const stream = doc.context.stream(compressed, {
      Type: 'XObject',
      Subtype: 'Image',
      Width: width,
      Height: height,
      ColorSpace: 'DeviceRGB',
      BitsPerComponent: 8,
      Filter: 'FlateDecode',
    });
    const page = doc.addPage([width / 2, height / 2]);
    const name = PDFName.of('ResumePage');
    page.node.setXObject(name, doc.context.register(stream));
    page.pushOperators(
      pushGraphicsState(),
      scale(width / 2, height / 2),
      drawObject(name),
      popGraphicsState(),
    );
  }
  return Buffer.from(await doc.save());
}

async function upload(req, res) {
  let pdf;
  try {
    pdf = await flatten(req.body?.pages);
  } catch (error) {
    if (error.status === 400) return res.status(400).json({ message: error.message });
    throw error;
  }
  const skills = Array.isArray(req.body.skills)
    ? uniqueSkills(
        req.body.skills.filter((s) => typeof s === 'string' && s.length <= 80).slice(0, 60),
      )
    : [];
  const merged = uniqueSkills([...(req.user.profile?.skills || []), ...skills]).slice(0, 60);
  const record = await Resume.create({
    owner: req.user._id,
    pdf,
    discardAfter: new Date(Date.now() + 86400000),
  });
  const previous = await User.findOneAndUpdate(
    { _id: req.user._id },
    {
      $set: {
        resumeAsset: { publicId: String(record._id), resourceType: 'pages' },
        'profile.skills': merged,
      },
      $unset: { resumeURL: 1 },
    },
    { returnDocument: 'before' },
  ).select('resumeAsset');
  await Resume.updateOne({ _id: record._id }, { $unset: { discardAfter: 1 } });
  const old = previous?.resumeAsset;
  if (
    old?.resourceType === 'pages' &&
    !(await Application.exists({ candidateId: req.user._id, 'resumeAsset.publicId': old.publicId }))
  ) {
    await Resume.updateOne(
      { _id: old.publicId, owner: req.user._id },
      { $set: { discardAfter: new Date(Date.now() + 86400000) } },
    );
  }
  res.json({
    message: 'Résumé saved',
    hasResume: true,
    parsingAvailable: true,
    fileParams: { skills },
    profile: { skills: merged },
  });
}

async function read(res, asset, owner) {
  const record = await Resume.findOne({ _id: asset.publicId, owner }).select('+pdf');
  if (!record) return res.status(404).json({ message: 'Résumé unavailable' });
  return res.set('Cache-Control', 'no-store').json({ pdf: record.pdf.toString('base64') });
}
module.exports = { upload, read, flatten };
