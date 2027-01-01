import type { Locale } from './types';

type ExperienceCopy = {
  restoredTitle: string;
  restoredTitleName: (name: string) => string;
  restoredAttending: string;
  restoredMixed: string;
  restoredDeclining: string;
  restoredNotYou: string;
  changeTitle: string;
  changeBody: (contact: string) => string;
  changeMessage: (name: string) => string;
  stored: string;
  storedWithName: string;
  notStored: string;
  anotherGuest: string;
  anotherGuestBody: string;
  startAnotherGuest: string;
  cancel: string;
  unconfirmed: string;
  conflict: string;
  closed: string;
  preview: string;
  unavailable: string;
  pendingSaved: string;
  pendingNotSaved: string;
};

export const rsvpExperienceCopy: Record<Locale, ExperienceCopy> = {
  en: {
    restoredTitle: 'Your RSVP is in',
    restoredTitleName: (name) => `${name}, your RSVP is in`,
    restoredAttending: 'You told us you are coming. We cannot wait to see you.',
    restoredMixed: 'Here is what you told us.',
    restoredDeclining: 'You told us you cannot make it. Thank you for letting us know.',
    restoredNotYou: 'Not you? This device was used for an earlier RSVP. You can send your own below.',
    changeTitle: 'Need to change your answer?',
    changeBody: (name) => `Just reply to our invitation message${name ? `, or message ${name} below,` : ''} and we will update it for you. Please do not send a second RSVP, as it would be counted twice.`,
    changeMessage: (name) => `Assalamualaikum${name ? `, this is ${name}` : ''}. I would like to change my RSVP for Aleem & Nurulain's wedding.`,
    stored: 'A confirmation is saved on this device for your next visit. Your personal message is not saved with it.',
    storedWithName: 'Your name and confirmation are saved on this device for your next visit. Your personal message is not saved with them.',
    notStored: 'Your RSVP was received, but this browser could not save the confirmation for your next visit. You can keep a screenshot for your records.',
    anotherGuest: 'RSVP for someone else',
    anotherGuestBody: 'This starts a new RSVP for a different person or family. It does not change the answer above, which stays with us. Only the copy saved on this device is replaced.',
    startAnotherGuest: 'Start a separate RSVP',
    cancel: 'Keep this confirmation',
    unconfirmed: 'We could not confirm whether your RSVP reached us. Your answers are kept unchanged so you can safely try sending again. To change them, please reply to the original invitation message.',
    conflict: 'An earlier RSVP was received with different answers. Please reply to the original invitation message to check or change it. Sending again here could create a separate response.',
    closed: 'Online RSVP has closed. Your answers remain on this page. Please reply to the original invitation message for help with your response.',
    preview: 'RSVP is not open yet. Your answers remain on this page; please return when responses open.',
    unavailable: 'Online RSVP is temporarily unavailable. Your answers remain on this page. Please try again later, or reply to the original invitation message for help.',
    pendingSaved: 'This attempted response is saved on this device. Keep these answers unchanged while checking whether it was received.',
    pendingNotSaved: 'This browser could not save your attempted response. Keep this page open to retry the same answers, or reply to the original invitation message for help.',
  },
  ms: {
    restoredTitle: 'RSVP anda telah diterima',
    restoredTitleName: (name) => `${name}, RSVP anda telah diterima`,
    restoredAttending: 'Anda telah memaklumkan bahawa anda akan hadir. Kami tidak sabar untuk bertemu anda.',
    restoredMixed: 'Inilah jawapan yang anda berikan.',
    restoredDeclining: 'Anda telah memaklumkan bahawa anda tidak dapat hadir. Terima kasih kerana memberitahu kami.',
    restoredNotYou: 'Bukan anda? Peranti ini pernah digunakan untuk RSVP terdahulu. Anda boleh menghantar RSVP anda sendiri di bawah.',
    changeTitle: 'Perlu mengubah jawapan anda?',
    changeBody: (name) => `Balas sahaja mesej jemputan kami${name ? `, atau hubungi ${name} di bawah,` : ''} dan kami akan mengemas kininya untuk anda. Mohon jangan hantar RSVP kedua kerana ia akan dikira dua kali.`,
    changeMessage: (name) => `Assalamualaikum${name ? `, saya ${name}` : ''}. Saya ingin mengubah RSVP saya untuk majlis perkahwinan Aleem & Nurulain.`,
    stored: 'Pengesahan disimpan pada peranti ini untuk lawatan seterusnya. Ucapan peribadi anda tidak disimpan bersamanya.',
    storedWithName: 'Nama dan pengesahan anda disimpan pada peranti ini untuk lawatan seterusnya. Ucapan peribadi anda tidak disimpan bersamanya.',
    notStored: 'RSVP anda telah diterima, tetapi pelayar ini tidak dapat menyimpan pengesahan untuk lawatan seterusnya. Anda boleh menyimpan tangkap layar sebagai rekod.',
    anotherGuest: 'RSVP untuk orang lain',
    anotherGuestBody: 'Ini memulakan RSVP baharu untuk orang atau keluarga lain. Jawapan di atas tidak berubah dan kekal bersama kami. Hanya salinan yang disimpan pada peranti ini akan digantikan.',
    startAnotherGuest: 'Mulakan RSVP berasingan',
    cancel: 'Kekalkan pengesahan ini',
    unconfirmed: 'Kami tidak dapat mengesahkan sama ada RSVP anda telah diterima. Jawapan anda dikekalkan supaya selamat untuk dihantar semula. Untuk mengubahnya, sila balas mesej jemputan asal.',
    conflict: 'RSVP terdahulu telah diterima dengan jawapan yang berbeza. Sila balas mesej jemputan asal untuk menyemak atau mengubahnya. Penghantaran semula di sini boleh mewujudkan jawapan berasingan.',
    closed: 'RSVP dalam talian telah ditutup. Jawapan anda masih ada pada halaman ini. Sila balas mesej jemputan asal untuk bantuan.',
    preview: 'RSVP belum dibuka. Jawapan anda masih ada pada halaman ini; sila kembali apabila RSVP dibuka.',
    unavailable: 'RSVP dalam talian tidak tersedia buat sementara waktu. Jawapan anda masih ada pada halaman ini. Sila cuba lagi kemudian atau balas mesej jemputan asal untuk bantuan.',
    pendingSaved: 'Jawapan yang cuba dihantar disimpan pada peranti ini. Kekalkan jawapan ini semasa menyemak sama ada RSVP telah diterima.',
    pendingNotSaved: 'Pelayar ini tidak dapat menyimpan jawapan yang cuba dihantar. Kekalkan halaman ini untuk mencuba jawapan yang sama, atau balas mesej jemputan asal untuk bantuan.',
  },
};
