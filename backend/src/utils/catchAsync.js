// src/utils/catchAsync.js

/**
 * Wraps an async controller function to catch errors and send consistent error responses
 * @param {Function} fn The async controller function to wrap
 * @returns {Function} Express middleware function
 */
const catchAsync = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch((error) => {
    console.log('Error caught in catchAsync:', error);
    
    // Check if headers have already been sent (e.g., for streaming responses)
    if (res.headersSent) {
      console.log('Headers already sent, cannot send error response');
      return;
    }
    
    // Send JSON error response for regular requests
    res.status(error.statusCode || 500).json({
      success: false,
      message: error.message || 'Internal Server Error',
      status: 'fail'
    });
  });
};

export { catchAsync };
