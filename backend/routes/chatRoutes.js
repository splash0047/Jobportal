const express = require('express');
const router = express.Router();
const { getChatHistory, markAsRead } = require('../controllers/chatController');
const { protect } = require('../middleware/authMiddleware');
const { body, param } = require('express-validator');
const validate = require('../middleware/validate');
const handle = require('../middleware/asyncHandler');

router.post(
  '/:userId',
  protect,
  [
    param('userId').isMongoId(),
    body('message').isString().bail().trim().isLength({ min: 1, max: 2000 }),
    validate,
  ],
  handle(async (req, res) => {
    const receiverId = req.params.userId;
    if (!(await require('../utils/chatAccess')(req.user._id, receiverId)))
      return res.status(403).json({ message: 'Chat unavailable' });
    const message = await require('../models/Message').create({
      senderId: req.user._id,
      receiverId,
      message: req.body.message,
    });
    req.app.get('io').to(receiverId).emit('receive_message', message);
    res.status(201).json(message);
  }),
);
router.get('/:userId', protect, [param('userId').isMongoId(), validate], handle(getChatHistory));
router.put('/read/:userId', protect, [param('userId').isMongoId(), validate], handle(markAsRead));

module.exports = router;
