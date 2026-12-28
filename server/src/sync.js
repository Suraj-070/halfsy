// Live updates. The server only says "something changed"; apps then fetch through the normal, checked routes.
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { User, Room } = require('./models');

function createSync(secret) {
  let io;
  // Everyone who shares a room with this person, and the person.
  const audience = async (userId) => {
    const rooms = await Room.find({ 'members.user': userId }).lean();
    return [String(userId), ...rooms.flatMap((r) => r.members.filter((m) => m.user).map((m) => String(m.user)))];
  };
  const attach = (server, origin) => {
    io = new Server(server, { cors: { origin } });
    io.use(async (socket, next) => {
      try {
        const { id, v } = jwt.verify(String(socket.handshake.auth?.token || ''), secret);
        const user = await User.findById(id);
        if (!user || (user.tokenVersion || 0) !== (v || 0)) throw new Error();
        socket.join(String(user._id));
        next();
      } catch { next(new Error('Please sign in')); }
    });
    return io;
  };
  // Runs after sign-in: tells the others once a change has been saved.
  const watch = async (req, res, next) => {
    if (!io || req.method === 'GET' || req.path === '/me/push') return next();
    // Taken before and after, so someone who just left or joined hears about it too.
    const before = await audience(req.user._id);
    res.on('finish', async () => {
      if (res.statusCode >= 300) return;
      try {
        const to = [...new Set([...before, ...await audience(req.user._id)])];
        io.to(to).emit('changed');
      } catch (e) { console.warn('Live update not sent:', e.message); }
    });
    next();
  };
  return { attach, watch };
}
module.exports = { createSync };
