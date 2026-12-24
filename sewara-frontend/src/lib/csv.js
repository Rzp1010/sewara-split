export function unduhCSV(dataCsv, namaFile) {
  const csvAman = dataCsv.replace(
    /(^|,)("?)([=+\-@\t\r])/gm,
    (_, pemisah, kutip, awal) => `${pemisah}${kutip}'${awal}`,
  );
  const blob = new Blob([csvAman], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = namaFile;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
