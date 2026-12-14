export const MAX_CUSTOM_TRAVELERS = 100;

export const isValidCustomTravelerCount = (value) =>
  Number.isInteger(value) && value >= 7 && value <= MAX_CUSTOM_TRAVELERS;

export const calculateBudgetTotals = ({ dailyBase, travelers, days }) => {
  const hotelPerDay = Math.round(dailyBase * 0.45);
  const foodPerDay = Math.round(dailyBase * 0.25);
  const localTransitPerDay = Math.round(dailyBase * 0.2);
  const ticketsMiscPerDay = Math.round(dailyBase * 0.1);

  const totalHotel = hotelPerDay * Math.ceil(travelers / 2) * (days > 1 ? days - 1 : 1);
  const totalFood = foodPerDay * travelers * days;
  const totalTransit = localTransitPerDay * travelers * days;
  const totalTickets = ticketsMiscPerDay * travelers * days;

  return {
    totalHotel,
    totalFood,
    totalTransit,
    totalTickets,
    adjustedTotal: totalHotel + totalFood + totalTransit + totalTickets,
  };
};
