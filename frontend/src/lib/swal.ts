import Swal from 'sweetalert2';

export default Swal.mixin({
  background: '#1a1a1a',
  color: '#e5e5e5',
  confirmButtonColor: '#8b5cf6',
  cancelButtonColor: '#2e2e2e',
  customClass: {
    popup: 'swal-dark-popup',
    cancelButton: 'swal-cancel-btn',
  },
});
