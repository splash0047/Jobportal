const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGO_URI);

    // Do not accept writes until the unique email and application indexes exist.
    await Promise.all([
      require('../models/User').init(),
      require('../models/Application').init(),
      require('../models/Job').init(),
      require('../models/ExternalApplication').init(),
    ]);
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
