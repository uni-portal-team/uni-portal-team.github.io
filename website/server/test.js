console.log('Testing AI route import...');

try {
  // Try to require the aiRoutes file
  const aiRoutes = require('./routes/aiRoutes');
  console.log('✅ aiRoutes imported successfully');
  console.log('Exported type:', typeof aiRoutes);
  
  // Check if it's a router
  if (aiRoutes && typeof aiRoutes === 'object') {
    console.log('✅ aiRoutes is an object');
  }
} catch (error) {
  console.error('❌ Error importing aiRoutes:', error.message);
  console.error('Full error:', error);
}