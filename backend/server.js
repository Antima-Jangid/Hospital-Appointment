const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const app = express();

app.use(cors());
app.use(express.json());

mongoose.connect('mongodb://localhost:27017/hospital', {
  useNewUrlParser: true,
  useUnifiedTopology: true
}).then(() => console.log('MongoDB Connected!'));

// Schemas
const userSchema = new mongoose.Schema({
  username: {type:String, unique:true, required:true},
  password: String,
  role: {type:String, enum:['patient','doctor'], required:true}
});
const User = mongoose.model('User', userSchema);

const appointmentSchema = new mongoose.Schema({
  patientId: mongoose.Schema.Types.ObjectId,
  doctorId: mongoose.Schema.Types.ObjectId,
  date: Date,
  status: {type:String, default:'booked'}
});
const Appointment = mongoose.model('Appointment', appointmentSchema);

// Auth Middleware
const auth = (req, res, next) => {
  const token = req.header('Authorization')?.replace('Bearer ', '');
  if (!token) return res.status(401).json({error:'No token'});
  try {
    const decoded = jwt.verify(token, 'secret');
    req.user = decoded;
    next();
  } catch (e) {
    res.status(401).json({error:'Invalid token'});
  }
};

// REGISTER - FIXED ✅
app.post('/api/register', async (req, res) => {
  try {
    const {username, password, role} = req.body;
    console.log('Register attempt:', {username, role}); // DEBUG
    
    // Check if user exists
    const existingUser = await User.findOne({username});
    if (existingUser) {
      return res.status(400).json({error: 'Username already exists'});
    }
    
    const hashed = await bcrypt.hash(password, 10);
    const user = new User({username, password: hashed, role});
    await user.save();
    
    const token = jwt.sign({id: user._id}, 'secret');
    res.json({ 
      token, 
      user: {id: user._id, username, role},
      message: 'Registration successful!'
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({error: error.message});
  }
});

// LOGIN
app.post('/api/login', async (req, res) => {
  try {
    const {username, password} = req.body;
    const user = await User.findOne({username});
    if (!user || !await bcrypt.compare(password, user.password)) {
      return res.status(400).json({error:'Invalid credentials'});
    }
    const token = jwt.sign({id: user._id}, 'secret');
    res.json({token, user:{id: user._id, username: user.username, role: user.role}});
  } catch (error) {
    res.status(400).json({error: error.message});
  }
});

// GET USERS
app.get('/api/users', auth, async (req, res) => {
  const users = await User.find({}, 'username role');
  res.json(users);
});

// BOOK APPOINTMENT
// BOOK APPOINTMENT - FIXED ✅
app.post('/api/appointments/book', auth, async (req, res) => {
  try {
    const { doctorId, date } = req.body;
    console.log('Book attempt:', { patientId: req.user.id, doctorId, date }); // DEBUG
    
    // Validation
    if (!doctorId || !date) {
      return res.status(400).json({ error: 'Doctor ID and date required' });
    }

    const appt = new Appointment({
      patientId: req.user.id, 
      doctorId, 
      date: new Date(date)
    });
    
    await appt.save();
    res.status(201).json({ 
      message: 'Appointment booked!', 
      appointment: appt 
    });
  } catch (error) {
    console.error('Book error:', error);
    res.status(400).json({ error: error.message });
  }
});

// GET APPOINTMENTS - FIXED ✅
app.get('/api/appointments', auth, async (req, res) => {
  try {
    const appts = await Appointment.find({ patientId: req.user.id })
      .populate('doctorId', 'username');
    res.json(appts);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// CANCEL APPOINTMENT
app.delete('/api/appointments/:id/cancel', auth, async (req, res) => {
  try {
    const appt = await Appointment.findOneAndUpdate(
      {_id: req.params.id, patientId: req.user.id},
      {status: 'cancelled'},
      {new: true}
    );
    if (!appt) return res.status(404).json({error: 'Appointment not found'});
    res.json({message: 'Cancelled successfully'});
  } catch (error) {
    res.status(400).json({error: error.message});
  }
});

// GET APPOINTMENTS
app.get('/api/appointments', auth, async (req, res) => {
  const appts = await Appointment.find({patientId: req.user.id});
  res.json(appts);
});

app.listen(5000, () => {
  console.log('🚀 Server running on http://localhost:5000');
  console.log('📱 Frontend: http://localhost:3000');
});